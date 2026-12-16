import { rm, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { randomBytes } from 'crypto'
import type { Codec, CropRect, MediaInfo } from '@shared/types'
import { log } from '../log'
import { ffmpegPath } from './paths'
import { QUALITY_CRF, cropFilter, gopFrames } from './quality'
import { isCancelled, run, TimeoutError } from './process'

const CHUNK_SEC = 2
const CHUNKS = 2
const SAMPLE_TIMEOUT_MS = 120_000

/**
 * the length, in seconds, of the parts of the source that share one sample.
 * How hard a video is to encode changes across a recording, but not from one
 * second to the next. So a small move of a trim handle does not start a new
 * sample encode.
 */
const REGION_SEC = 15

const measured = new Map<string, number>()
const unmeasurable = new Set<string>()
const inFlight = new Map<string, Promise<number | null>>()

/**
 * the last measurement of each region, with any crop, and the number of
 * pixels it measured. scaledVideoBitrateK scales it to another crop.
 */
const latest = new Map<string, { bitrateK: number; pixels: number }>()

function regionKey(info: MediaInfo, codec: Codec, midpoint: number): string {
    const region = Math.round(midpoint / REGION_SEC)
    return `${info.path}|${info.sizeBytes}|${codec}|${region}`
}

function cacheKey(info: MediaInfo, codec: Codec, midpoint: number, crop: CropRect | null): string {
    return `${regionKey(info, codec, midpoint)}|${crop ? cropFilter(crop) : ''}`
}

const pixelsOf = (info: MediaInfo, crop: CropRect | null): number =>
    crop ? crop.width * crop.height : info.width * info.height

/**
 * The video bitrate of a fixed-quality export of this span, without a new
 * sample encode. It is the measurement of this crop if there is one. If not,
 * it is the last measurement of the same region with another crop, scaled by
 * the number of pixels. Null when the region has no measurement.
 *
 * This keeps the estimate quick while the user changes the crop. The bitrate
 * does not change exactly with the number of pixels, so the export measures
 * the final crop again.
 */
export function scaledVideoBitrateK(
    info: MediaInfo,
    start: number,
    end: number,
    codec: Codec,
    crop: CropRect | null = null
): number | null {
    const midpoint = start + Math.max(0.1, end - start) / 2
    const hit = measured.get(cacheKey(info, codec, midpoint, crop))
    if (hit !== undefined) return hit
    const ref = latest.get(regionKey(info, codec, midpoint))
    return ref ? Math.round((ref.bitrateK * pixelsOf(info, crop)) / ref.pixels) : null
}

/** the start points of the samples, evenly spaced inside the span. */
function samplePoints(start: number, end: number): number[] {
    const span = end - start
    const points: number[] = []
    for (let i = 0; i < CHUNKS; i++) {
        const centre = start + (span * (i + 0.5)) / CHUNKS
        points.push(Math.min(Math.max(start, centre - CHUNK_SEC / 2), end - CHUNK_SEC))
    }
    return points
}

/**
 * Encodes one part of the source with the export settings and gives its size.
 * The settings must be the same as in preciseCut, or the measured bitrate is
 * wrong for the export. So both use the same CRF and keyframe interval.
 */
async function chunkBytes(
    info: MediaInfo,
    codec: Codec,
    at: number,
    seconds: number,
    crop: CropRect | null
): Promise<number> {
    const out = join(tmpdir(), `fftrim-sample-${randomBytes(6).toString('hex')}.mp4`)
    try {
        // prettier-ignore
        await run(
            ffmpegPath,
            [
                '-hide_banner', '-nostdin',
                '-y',
                '-ss', String(at),
                '-i', info.path,
                '-t', String(seconds),
                '-c:v', codec === 'h265' ? 'libx265' : 'libx264',
                '-crf', String(QUALITY_CRF[codec]),
                '-pix_fmt', 'yuv420p',
                '-g', String(gopFrames(info.fps)),
                ...(crop ? ['-vf', cropFilter(crop)] : []),
                '-an',
                out
            ],
            { timeoutMs: SAMPLE_TIMEOUT_MS, cancellable: true }
        )
        return (await stat(out)).size
    } finally {
        await rm(out, { force: true }).catch(() => {})
    }
}

/**
 * The video bitrate of a fixed-quality export of this span, found by encoding
 * small parts of it. Null when the sample encode fails. The caller then uses
 * its guessed bitrate, and the estimate does not fail.
 *
 * A short span is encoded completely. This takes no longer than the samples
 * and gives the exact bitrate.
 */
export async function measureVideoBitrateK(
    info: MediaInfo,
    start: number,
    end: number,
    codec: Codec,
    crop: CropRect | null = null
): Promise<number | null> {
    const span = Math.max(0.1, end - start)
    const key = cacheKey(info, codec, start + span / 2, crop)

    const hit = measured.get(key)
    if (hit !== undefined) return hit
    if (unmeasurable.has(key)) return null
    const pending = inFlight.get(key)
    if (pending) return pending

    const whole = span <= CHUNKS * CHUNK_SEC
    const points = whole ? [start] : samplePoints(start, end)
    const seconds = whole ? span : CHUNK_SEC

    const task = (async (): Promise<number | null> => {
        try {
            let bytes = 0
            for (const at of points) bytes += await chunkBytes(info, codec, at, seconds, crop)
            const bitrateK = Math.round((bytes * 8) / (points.length * seconds) / 1000)
            measured.set(key, bitrateK)
            latest.set(regionKey(info, codec, start + span / 2), {
                bitrateK,
                pixels: pixelsOf(info, crop)
            })
            return bitrateK
        } catch (err) {
            // A sample that timed out will be slow again, and each move of a trim
            // handle asks for a new one. So this span is not sampled again. Other
            // failures are fast, so the next request tries again.
            if (err instanceof TimeoutError) unmeasurable.add(key)
            else if (!isCancelled()) log.warn('could not sample the source for an estimate', err)
            return null
        } finally {
            inFlight.delete(key)
        }
    })()

    inFlight.set(key, task)
    return task
}
