import { rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { randomBytes } from 'crypto'
import { log } from '../log'
import { ffmpegPath } from './paths'
import { run } from './process'

/**
 * The thumbnail is made at twice the size it shows at, so it stays sharp on a
 * screen with 200% scaling. All sizes here are in image pixels.
 */
export const THUMB_SCALE = 2
const FRAME_H = 96
const FRAME_MIN_W = 54
const FRAME_MAX_W = 192
const STRIP_W = 14
const HOLE_SIZE = 8
const HOLE_PITCH = 16
const STRIP_COLOR = '0x111111'
const HOLE_COLOR = '0xe8e8e8'

/** where in the clip the frame comes from, as a fraction of its length. */
const FRAME_AT = 0.3

const THUMB_TIMEOUT_MS = 15_000

let current: string | null = null

function remove(path: string): void {
    try {
        rmSync(path, { force: true })
    } catch (err) {
        log.warn('could not remove the thumbnail', path, err)
    }
}

/**
 * The filter that makes the thumbnail: one frame, cut to fill the frame box,
 * with a dark film strip on each side, the same as Windows Explorer shows a
 * video. The frame width follows the aspect ratio of the video, within limits.
 * A very narrow or very wide video is cut to fit.
 */
export function thumbnailFilter(aspect: number): string {
    const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9
    const w = Math.min(FRAME_MAX_W, Math.max(FRAME_MIN_W, Math.round((FRAME_H * ratio) / 2) * 2))
    const inset = (STRIP_W - HOLE_SIZE) / 2
    const holes: string[] = []
    for (let y = (HOLE_PITCH - HOLE_SIZE) / 2; y + HOLE_SIZE <= FRAME_H; y += HOLE_PITCH) {
        for (const x of [inset, STRIP_W + w + inset]) {
            holes.push(
                `drawbox=x=${x}:y=${y}:w=${HOLE_SIZE}:h=${HOLE_SIZE}:color=${HOLE_COLOR}:t=fill`
            )
        }
    }
    return [
        `scale=${w}:${FRAME_H}:force_original_aspect_ratio=increase:flags=lanczos`,
        `crop=${w}:${FRAME_H}`,
        `pad=${w + 2 * STRIP_W}:${FRAME_H}:${STRIP_W}:0:color=${STRIP_COLOR}`,
        ...holes
    ].join(',')
}

/**
 * Makes a thumbnail of an exported video in the temporary folder. Only the
 * thumbnail of the last export is kept. Null when ffmpeg fails, because a
 * missing thumbnail must not fail the export.
 */
export async function makeThumbnail(
    video: string,
    aspect: number,
    durationSec: number
): Promise<string | null> {
    discardThumbnail()
    const out = join(tmpdir(), `fftrim-thumb-${randomBytes(6).toString('hex')}.png`)
    const at = Math.max(0, durationSec * FRAME_AT)
    try {
        // prettier-ignore
        await run(
            ffmpegPath,
            [
                '-v', 'error', '-y',
                '-ss', String(Math.round(at * 1000) / 1000),
                '-i', video,
                '-frames:v', '1',
                '-vf', thumbnailFilter(aspect),
                out
            ],
            { timeoutMs: THUMB_TIMEOUT_MS }
        )
        current = out
        return out
    } catch (err) {
        log.warn('could not make a thumbnail of the export', err)
        remove(out)
        return null
    }
}

export function discardThumbnail(): void {
    if (!current) return
    remove(current)
    current = null
}
