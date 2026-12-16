/** the lowest video bitrate an export uses, also when the budget is smaller. */
export const MIN_VIDEO_BITRATE_K = 100

/** the lowest audio bitrate an export uses. A very small budget gets this bitrate. */
export const MIN_AUDIO_BITRATE_K = 64

/** the part of a target that the plan uses. The rest is a margin, so the file stays below the target. */
export const SAFETY = 0.95

/** the smallest crop width or height, in pixels. */
export const MIN_CROP = 32

/**
 * the step every crop value moves in, in pixels. The exported video stores
 * colour once for each 2×2 block of pixels, so every crop value must be even.
 * The encoder refuses an odd width or height, and ffmpeg moves an odd crop
 * position by one pixel.
 */
export const CROP_STEP = 2

/** the highest game audio or microphone volume, in percent of the recorded volume. */
export const MAX_VOLUME = 300

/** the step the volume sliders move in, in percent. */
export const VOLUME_STEP = 5

/** a volume a slider can set: a whole percentage from 0 to MAX_VOLUME. */
export function validVolume(value: unknown): value is number {
    return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_VOLUME
}

/** the largest microphone delay either way, in milliseconds. */
export const MAX_MIC_DELAY_MS = 2000

/** the step the microphone delay moves in, in milliseconds. */
export const MIC_DELAY_STEP_MS = 10

/**
 * a microphone delay the control can set: whole milliseconds from
 * -MAX_MIC_DELAY_MS to MAX_MIC_DELAY_MS. A positive delay plays the microphone
 * later, a negative one earlier.
 */
export function validMicDelay(value: unknown): value is number {
    return Number.isInteger(value) && Math.abs(value as number) <= MAX_MIC_DELAY_MS
}

/**
 * the smallest target for a clip of this length, in bytes. It is rounded up,
 * so a target of this size is above the lowest bitrates, not on them.
 */
export function minTargetBytes(durationSec: number, hasAudio: boolean): number {
    const floorK = MIN_VIDEO_BITRATE_K + (hasAudio ? MIN_AUDIO_BITRATE_K : 0)
    return Math.ceil((floorK * 1000 * durationSec) / 8 / SAFETY)
}
