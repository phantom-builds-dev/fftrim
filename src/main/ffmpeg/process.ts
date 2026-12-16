import { spawn, ChildProcess } from 'child_process'
import { basename } from 'path'
import { log } from '../log'
import { ffmpegPath } from './paths'

export type ProgressCb = (fraction: number) => void

/**
 * ffmpeg or ffprobe stopped with an exit code that is not zero. Its stderr goes
 * only to the log file. See userMessage for the text that the window shows.
 */
export class FfmpegError extends Error {
    constructor(
        readonly code: number | null,
        readonly bin: string,
        readonly stderr: string = ''
    ) {
        super(`${bin} exited with code ${code}`)
        this.name = 'FfmpegError'
    }
}

/**
 * ffmpeg or ffprobe took too long and was stopped. This error is separate from
 * other failures, so a caller can stop and not try again.
 */
export class TimeoutError extends Error {
    constructor(readonly bin: string) {
        super(`${bin} timed out`)
        this.name = 'TimeoutError'
    }
}

/**
 * The user stopped the export. The error itself says this, so a caller does not
 * read the cancelled flag. The flag cannot tell which failure is which, and a
 * flag from an earlier export could hide a real error.
 */
export class CancelledError extends Error {
    constructor() {
        super('Export cancelled.')
        this.name = 'CancelledError'
    }
}

/**
 * The processes that a cancel stops: the export encodes and the sample encodes
 * of an estimate. A cancel while a sample encodes must also stop the sample, or
 * the export seems to hang.
 */
const children = new Set<ChildProcess>()
let cancelled = false

export function cancel(): void {
    cancelled = true
    for (const child of children) child.kill('SIGKILL')
    children.clear()
}

export function resetCancel(): void {
    cancelled = false
}

export function isCancelled(): boolean {
    return cancelled
}

const STDERR_CAP = 8192
const PROBE_TIMEOUT_MS = 30_000

/**
 * Runs ffmpeg and reports the progress as a fraction of durationSec.
 *
 * `cwd` is the folder for files with relative names, such as the two-pass stats
 * files (see twoPassEncode). All other paths that the app gives are absolute.
 */
export function runFfmpeg(
    args: string[],
    durationSec: number,
    onProgress: ProgressCb,
    cwd?: string
): Promise<void> {
    return new Promise((resolve, reject) => {
        if (cancelled) {
            reject(new CancelledError())
            return
        }

        log.info('ffmpeg', args.join(' '))
        // prettier-ignore
        const child = spawn(ffmpegPath, ['-hide_banner', '-nostdin', '-progress', 'pipe:1', ...args], { cwd })
        children.add(child)

        let stderr = ''
        child.stderr.on('data', (chunk: Buffer) => {
            stderr = (stderr + chunk.toString()).slice(-STDERR_CAP)
        })

        let stdout = ''
        child.stdout.on('data', (chunk: Buffer) => {
            stdout += chunk.toString()
            const lines = stdout.split('\n')
            stdout = lines.pop() ?? ''
            for (const line of lines) {
                const [key, value] = line.split('=')
                if (key === 'out_time_us' && value !== 'N/A') {
                    const secs = Number(value) / 1_000_000
                    if (Number.isFinite(secs)) onProgress(Math.min(1, secs / durationSec))
                }
            }
        })

        let startFailed = false
        child.on('error', (err) => {
            children.delete(child)
            startFailed = true
            log.error('ffmpeg failed to start', err)
            reject(err)
        })
        child.on('close', (code) => {
            children.delete(child)
            if (startFailed) return
            if (cancelled) reject(new CancelledError())
            else if (code === 0) {
                onProgress(1)
                resolve()
            } else {
                log.error(`ffmpeg exited with code ${code}\n${stderr}`)
                reject(new FfmpegError(code, 'ffmpeg', stderr))
            }
        })
    })
}

interface RunOptions {
    timeoutMs?: number
    /**
     * true when a cancel can stop this run. It is set for the sample encodes of
     * an estimate. It is not set for a probe, because a probe belongs to opening
     * a file, not to the export. The run does not read the cancelled flag. The
     * flag stays set until the next export starts, and a run that starts after
     * a cancel is a new request.
     */
    cancellable?: boolean
}

export function run(bin: string, args: string[], opts: RunOptions = {}): Promise<string> {
    const { timeoutMs = PROBE_TIMEOUT_MS, cancellable = false } = opts

    return new Promise((resolve, reject) => {
        const child = spawn(bin, args)
        if (cancellable) children.add(child)

        let stdout = ''
        let stderr = ''
        let settled = false

        const finish = (fn: () => void): void => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            children.delete(child)
            fn()
        }

        const timer = setTimeout(() => {
            child.kill('SIGKILL')
            finish(() => reject(new TimeoutError(basename(bin))))
        }, timeoutMs)

        child.stdout.on('data', (c: Buffer) => (stdout += c.toString()))
        child.stderr.on('data', (c: Buffer) => (stderr += c.toString()))
        child.on('error', (err) => finish(() => reject(err)))
        child.on('close', (code) => {
            finish(() => {
                if (code === 0) {
                    resolve(stdout)
                    return
                }
                const name = basename(bin)
                log.error(`${name} exited with code ${code}\n${stderr}`)
                reject(new FfmpegError(code, name, stderr))
            })
        })
    })
}
