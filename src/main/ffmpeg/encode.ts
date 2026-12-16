import { rmSync, existsSync, statSync } from 'fs'
import { rm } from 'fs/promises'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { randomBytes } from 'crypto'
import type { MediaInfo, ExportOptions, ExportPlan } from '@shared/types'
import { log } from '../log'
import { sameFile } from '../media/sameFile'
import { nullSink } from './paths'
import {
    resolvePlan,
    validateCrop,
    validateMic,
    validateMicDelay,
    validateSpan,
    validateVolume
} from './plan'
import { runFfmpeg, resetCancel, type ProgressCb } from './process'
import { cropFilter } from './quality'
import { audioArgs } from './audio'

const PASS1_WEIGHT = 0.3

/**
 * A stopped encoder does not close its output file immediately, and Windows
 * cannot delete a file that is open. The delete is tried again, so a cancelled
 * export does not leave a partial mp4 in the user's folder.
 */
const DISCARD_ATTEMPTS = 5
const DISCARD_WAIT_MS = 100

let running = false
let inFlightOutput: string | null = null

export function isExporting(): boolean {
    return running
}

/**
 * Stops the thread while it waits. Used only when the app quits, because that
 * code cannot wait for a promise.
 */
function sleepSync(ms: number): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

export function discardInFlightOutput(): void {
    if (!inFlightOutput) return
    const target = inFlightOutput
    inFlightOutput = null

    for (let attempt = 0; attempt < DISCARD_ATTEMPTS; attempt++) {
        try {
            rmSync(target, { force: true })
            return
        } catch (err) {
            if (attempt === DISCARD_ATTEMPTS - 1) {
                log.warn('could not remove partial output', target, err)
                return
            }
            sleepSync(DISCARD_WAIT_MS)
        }
    }
}

/**
 * Checks the source, the microphone file and the output folder before ffmpeg
 * starts. Each of them can be gone since the user chose it, for example on a
 * removed drive. Without this check, the user sees only an encoder exit code.
 */
function checkPaths(opts: ExportOptions): void {
    let source: boolean
    try {
        source = statSync(opts.input).isFile()
    } catch {
        source = false
    }
    if (!source) {
        throw new Error('The source video is no longer there. It may have been moved or deleted.')
    }
    if (opts.mic?.kind === 'file' && !existsSync(opts.mic.path)) {
        throw new Error(
            'The microphone file is no longer there. It may have been moved or deleted.'
        )
    }
    if (!existsSync(dirname(opts.output))) {
        throw new Error('The folder you chose no longer exists. Pick another place to save.')
    }
}

/**
 * Runs one export at a time. If the export fails, the partial output is
 * deleted. The plan is made here, not taken from the window.
 *
 * The checks run before the export takes the output path. A failure after that
 * point deletes the output, and a rejected export must not delete a file that
 * it did not write.
 */
export async function runExport(
    opts: ExportOptions,
    info: MediaInfo,
    onProgress: ProgressCb
): Promise<void> {
    if (running) throw new Error('An export is already in progress.')
    if (sameFile(opts.input, opts.output)) {
        throw new Error('The output file must be different from the source file.')
    }
    if (opts.mic?.kind === 'file' && sameFile(opts.mic.path, opts.output)) {
        throw new Error('The output file must be different from the microphone file.')
    }
    validateSpan(info, opts.start, opts.end, opts.targetBytes ?? 0)
    validateCrop(info, opts.crop)
    validateMic(info, opts.mic)
    validateVolume(opts.gameVolume)
    validateVolume(opts.micVolume)
    validateMicDelay(opts.micDelay)
    checkPaths(opts)

    running = true
    inFlightOutput = opts.output
    resetCancel()
    try {
        const plan = await resolvePlan(
            info,
            opts.start,
            opts.end,
            opts.targetBytes ?? 0,
            opts.codec ?? 'h264',
            opts.mute ?? false,
            opts.crop ?? null,
            opts.mic ?? null
        )
        if (plan.mode === 'trim') await preciseCut(opts, info, plan, onProgress)
        else await twoPassEncode(opts, plan, info, onProgress)
    } catch (err) {
        await rm(opts.output, { force: true }).catch(() => {})
        throw err
    } finally {
        running = false
        inFlightOutput = null
        resetCancel()
    }
}

/**
 * An export at a fixed quality. Every frame is encoded again, so the clip starts
 * on the exact frame the user chose. A copy of the video stream can start only
 * on a keyframe, which can be some seconds earlier.
 *
 * `-maxrate` and `-bufsize` are added when the user set a target size. See
 * vbvFor.
 *
 * The frame rate does not change. This mode has no stats file that needs a
 * constant frame rate, so a variable frame rate source keeps its timing.
 *
 * The audio is also encoded again. A copied audio track cannot start on an
 * exact frame, so the file would start with up to half a second of earlier
 * audio for the player to skip.
 */
async function preciseCut(
    opts: ExportOptions,
    info: MediaInfo,
    plan: ExportPlan,
    onProgress: ProgressCb
): Promise<void> {
    const codec = opts.codec ?? 'h264'
    const vcodec = codec === 'h265' ? 'libx265' : 'libx264'
    const { durationSec } = plan
    const cap = plan.maxrateK
        ? ['-maxrate', `${plan.maxrateK}k`, '-bufsize', `${plan.bufsizeK}k`]
        : []
    const vf = opts.crop ? ['-vf', cropFilter(opts.crop)] : []
    const audio = audioArgs(opts, info, plan.audioBitrateK ?? 0)

    // prettier-ignore
    await runFfmpeg(
        [
            '-y',
            '-ss', String(opts.start),
            '-i', opts.input,
            ...audio.inputs,
            '-t', String(durationSec),
            '-c:v', vcodec,
            '-crf', String(plan.crf),
            '-g', String(plan.gop),
            '-pix_fmt', 'yuv420p',
            ...vf,
            ...cap,
            ...(codec === 'h265' ? ['-tag:v', 'hvc1'] : []),
            ...audio.output,
            '-movflags', '+faststart',
            opts.output
        ],
        durationSec,
        onProgress
    )
}

/**
 * An export at a fixed bitrate, in two passes.
 *
 * Both passes use `-fps_mode cfr`. The two passes must have the same number of
 * frames, or the second x264 pass reads past the end of the stats file and
 * crashes. Without this option, ffmpeg uses a variable frame rate in the first
 * pass and a constant frame rate in the second. On most sources, the frame
 * counts are then different by one frame.
 *
 * The stats files have names relative to a working folder. x265 reads all its
 * options as one text with colons between them, so the colon after a Windows
 * drive letter ends an absolute path: `stats=C:\...` becomes `stats=C`.
 *
 * The crop comes before the scale in the filter chain, because the crop is in
 * source pixels. A lower frame rate comes between them, so the scale works on
 * fewer frames.
 */
async function twoPassEncode(
    opts: ExportOptions,
    plan: ExportPlan,
    info: MediaInfo,
    onProgress: ProgressCb
): Promise<void> {
    const codec = opts.codec ?? 'h264'
    const vcodec = codec === 'h265' ? 'libx265' : 'libx264'
    const { durationSec } = plan
    const workDir = tmpdir()
    const passLog = `fftrim-${randomBytes(6).toString('hex')}`
    const statsFile = `${passLog}.log`
    const filters = [
        ...(opts.crop ? [cropFilter(opts.crop)] : []),
        ...(plan.outputFps ? [`fps=${plan.outputFps}`] : []),
        ...(plan.scaleHeight ? [`scale=-2:${plan.scaleHeight}`] : [])
    ]
    const vf = filters.length > 0 ? ['-vf', filters.join(',')] : []
    const vbr = `${plan.videoBitrateK}k`

    const passArgs = (n: 1 | 2): string[] =>
        codec === 'h265'
            ? ['-x265-params', `pass=${n}:stats=${statsFile}:log-level=error`]
            : ['-passlogfile', passLog, '-pass', String(n)]

    // prettier-ignore
    const common = (n: 1 | 2, extraInputs: string[] = []): string[] => [
        '-y',
        '-ss', String(opts.start),
        '-i', opts.input,
        ...extraInputs,
        '-t', String(durationSec),
        '-c:v', vcodec,
        '-b:v', vbr,
        '-fps_mode', 'cfr',
        '-pix_fmt', 'yuv420p',
        ...(codec === 'h265' ? ['-tag:v', 'hvc1'] : []),
        ...vf,
        ...passArgs(n)
    ]

    const pass1 = [...common(1), '-an', '-f', 'null', nullSink]

    const audio = audioArgs(opts, info, plan.audioBitrateK ?? 0)
    const pass2 = [
        ...common(2, audio.inputs),
        ...audio.output,
        '-movflags',
        '+faststart',
        opts.output
    ]

    try {
        await runFfmpeg(pass1, durationSec, (f) => onProgress(f * PASS1_WEIGHT), workDir)
        await runFfmpeg(
            pass2,
            durationSec,
            (f) => onProgress(PASS1_WEIGHT + f * (1 - PASS1_WEIGHT)),
            workDir
        )
    } finally {
        await cleanupPassLogs(workDir, passLog, statsFile)
    }
}

async function cleanupPassLogs(workDir: string, passLog: string, statsFile: string): Promise<void> {
    const candidates = [
        `${passLog}-0.log`,
        `${passLog}-0.log.mbtree`,
        statsFile,
        `${statsFile}.cutree`
    ]
    await Promise.all(candidates.map((f) => rm(join(workDir, f), { force: true }).catch(() => {})))
}
