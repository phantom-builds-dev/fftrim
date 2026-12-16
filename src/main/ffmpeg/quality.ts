import type { Codec, CropRect, MediaInfo } from '@shared/types'

/**
 * The CRF for each encoder at which the export looks the same as the source.
 * The two encoders use different CRF scales, so the numbers are different.
 */
export const QUALITY_CRF: Record<Codec, number> = { h264: 18, h265: 22 }

/**
 * the bits per pixel that each encoder uses at its QUALITY_CRF. This is only a
 * first guess. Two clips with the same resolution and recording settings
 * measured 0.036 and 0.072 for h265, so an accurate figure comes from a sample
 * encode (sample.ts).
 */
const QUALITY_BPP: Record<Codec, number> = { h264: 0.079, h265: 0.036 }

/**
 * the time between keyframes, in seconds. It is fixed, so a two-second sample
 * has as many keyframes per second as the full export. A sample always starts
 * with a keyframe. With the libx264 default of 250 frames, the full export
 * would have far fewer keyframes per second than the sample.
 */
const GOP_SECONDS = 2

/** the audio bitrate of a fixed-quality export, in kbps. */
export const PRECISE_AUDIO_K = 192

const FALLBACK_FPS = 30

export function gopFrames(fps: number): number {
    return Math.max(1, Math.round((fps || FALLBACK_FPS) * GOP_SECONDS))
}

/** the pixels per second that the encoder must encode, in thousands. */
function pixelRateK(info: MediaInfo): number {
    return (info.width * info.height * (info.fps || FALLBACK_FPS)) / 1000
}

/**
 * The crop as an ffmpeg filter. ffmpeg turns a rotated video upright before
 * this filter runs, so the crop uses the pixels as they appear on screen, the
 * same as MediaInfo. The sample encode and the export both use this filter, so
 * the sample measures the same picture that the export writes.
 */
export function cropFilter(crop: CropRect): string {
    return `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`
}

/** the guessed video bitrate of a fixed-quality export, for when no sample is measured. */
export function fallbackQualityK(info: MediaInfo, codec: Codec): number {
    return Math.round(QUALITY_BPP[codec] * pixelRateK(info))
}
