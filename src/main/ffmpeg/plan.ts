import type { Codec, CropRect, MediaInfo, MicSource, ExportPlan } from '@shared/types'
import {
    CROP_STEP,
    MIN_AUDIO_BITRATE_K,
    MIN_CROP,
    MIN_VIDEO_BITRATE_K,
    SAFETY,
    validMicDelay,
    validVolume
} from '@shared/limits'
import { QUALITY_CRF, PRECISE_AUDIO_K, fallbackQualityK, gopFrames } from './quality'
import { measureVideoBitrateK, scaledVideoBitrateK } from './sample'

const DOWNSCALE_OPTIONS = [1080, 720, 480, 360]

/**
 * The approximate video bitrate in kbps that looks good when the picture is
 * scaled to a given height: about 2000 for 1920×1080, scaled by the number of
 * pixels. The width comes from the aspect ratio of the picture, so a narrow crop
 * needs less than a 16:9 frame of the same height. Below this bitrate, a smaller
 * resolution looks better than the full resolution.
 */
function minBitrateForHeightK(info: MediaInfo, h: number): number {
    const w = (info.width / info.height) * h
    return Math.round((2000 * w * h) / (1920 * 1080))
}

/**
 * the smallest height that keeps the source frame rate. Below it, the frame
 * rate goes down before the picture gets smaller again. Down to 720p, smooth
 * motion is more important than detail, but 480p looks blurred on a modern
 * screen.
 */
const FULL_RATE_MIN_HEIGHT = 720

/** the frame rate of an export with a lower frame rate. */
const REDUCED_FPS = 30

/**
 * how far above REDUCED_FPS a source can be and keep its frame rate. A variable
 * frame rate source recorded at 30 fps can have an average a little above 30.
 */
const REDUCED_FPS_TOLERANCE = 1

/**
 * how the bits a clip needs increase with its frame rate. Frames that are next
 * to each other are almost the same, so half the frames still need about two
 * thirds of the bits.
 */
const FRAME_RATE_EXPONENT = 0.6

/**
 * The lower frame rate for a source: always REDUCED_FPS, so 50, 60, 144 and
 * 165 fps all become 30. Null when the source is at or below 30 fps.
 */
export function reducedFrameRate(fps: number): number | null {
    return fps > REDUCED_FPS + REDUCED_FPS_TOLERANCE ? REDUCED_FPS : null
}

interface Step {
    height: number
    /** the lowered frame rate, or null for the source frame rate. */
    fps: number | null
    /** the video bitrate that this step needs to look good, in kbps. */
    needK: number
}

/**
 * The resolution and frame rate options, best first. The export uses the first
 * step that the budget is large enough for. If the budget is too small for all
 * steps, it uses the last step.
 */
function downscaleSteps(info: MediaInfo): Step[] {
    const heights = [info.height, ...DOWNSCALE_OPTIONS]
        .filter((h, i, a) => h <= info.height && a.indexOf(h) === i)
        .sort((a, b) => b - a)
    const fullRate = (h: number): Step => ({
        height: h,
        fps: null,
        needK: minBitrateForHeightK(info, h)
    })
    const reduced = reducedFrameRate(info.fps)
    if (!reduced) return heights.map(fullRate)

    const lowest = Math.min(FULL_RATE_MIN_HEIGHT, info.height)
    const saving = (info.fps / reduced) ** FRAME_RATE_EXPONENT
    return [
        ...heights.filter((h) => h >= lowest).map(fullRate),
        ...heights
            .filter((h) => h <= lowest)
            .map((h) => ({
                height: h,
                fps: reduced,
                needK: Math.round(minBitrateForHeightK(info, h) / saving)
            }))
    ]
}

const AUDIO_OPTIONS = [192, 128, 96, MIN_AUDIO_BITRATE_K]

/** the largest part of the budget that the audio can use, so enough is left for the picture. */
const AUDIO_BUDGET_SHARE = 0.125

/**
 * The audio bitrate comes from the budget per second, not from the target. Ten
 * megabytes is a lot for ten seconds and little for ten minutes.
 */
function pickAudioBitrateK(budgetTotalK: number): number {
    const affordable = AUDIO_OPTIONS.find((k) => k <= budgetTotalK * AUDIO_BUDGET_SHARE)
    return affordable ?? AUDIO_OPTIONS[AUDIO_OPTIONS.length - 1]
}

/**
 * the largest encoder buffer, in seconds of video. The file is at most
 * maxrate × duration + bufsize, so the buffer is also limited to a part of the
 * duration. Two seconds is very little of a five-minute clip, but a fifth of a
 * ten-second clip.
 */
const VBV_MAX_SECONDS = 2

/**
 * how many times larger than the target the guessed fixed-quality size can be
 * before the sample encode is skipped. Above this, the target sets the size,
 * and the two-pass export is used. It needs no sample.
 */
const MEASURE_HEADROOM = 3

function bytesFor(totalK: number, durationSec: number): number {
    return Math.round((totalK * 1000 * durationSec) / 8)
}

/**
 * The bitrate limits for a fixed-quality export with a target. CRF alone has no
 * size limit, so these values keep the file below the target. The encoder
 * lowers the quality before it goes above them.
 */
function vbvFor(
    targetBytes: number,
    durationSec: number,
    audioBitrateK: number
): { maxrateK: number; bufsizeK: number } {
    const totalK = Math.floor((targetBytes * 8 * SAFETY) / durationSec / 1000)
    const maxrateK = Math.max(MIN_VIDEO_BITRATE_K, totalK - audioBitrateK)
    const bufSeconds = Math.min(VBV_MAX_SECONDS, durationSec * (1 - SAFETY))
    return { maxrateK, bufsizeK: Math.max(1, Math.round(maxrateK * bufSeconds)) }
}

function qualityPlan(
    info: MediaInfo,
    durationSec: number,
    codec: Codec,
    measuredVideoK: number | null,
    audioBitrateK: number,
    vbv: { maxrateK: number; bufsizeK: number } | null
): ExportPlan {
    const videoBitrateK = measuredVideoK ?? fallbackQualityK(info, codec)

    return {
        mode: 'trim',
        durationSec,
        videoBitrateK,
        audioBitrateK,
        crf: QUALITY_CRF[codec],
        gop: gopFrames(info.fps),
        maxrateK: vbv?.maxrateK ?? null,
        bufsizeK: vbv?.bufsizeK ?? null,
        scaleHeight: null,
        downscaled: false,
        underTarget: vbv !== null,
        belowFloor: false,
        measured: measuredVideoK !== null,
        estimatedBytes: bytesFor(videoBitrateK + audioBitrateK, durationSec)
    }
}

/**
 * The export plan for a target size: the bitrate, and a smaller picture or a
 * lower frame rate when necessary. It runs no encoder, so the window can show
 * an estimate at once.
 *
 * A target is a maximum, not a goal. When a fixed-quality export is already
 * smaller than the target, the result is the fixed-quality plan, with the
 * target as its limit.
 */
export function planCompress(
    info: MediaInfo,
    start: number,
    end: number,
    targetBytes: number,
    codec: Codec,
    mute: boolean,
    measuredVideoK: number | null = null
): ExportPlan {
    const durationSec = Math.max(0.1, end - start)
    const budgetTotalK = Math.floor((targetBytes * 8 * SAFETY) / durationSec / 1000)
    const audioBitrateK = mute || !info.hasAudio ? 0 : pickAudioBitrateK(budgetTotalK)

    const qualityVideoK = measuredVideoK ?? fallbackQualityK(info, codec)
    if (bytesFor(qualityVideoK + audioBitrateK, durationSec) <= targetBytes * SAFETY) {
        const vbv = vbvFor(targetBytes, durationSec, audioBitrateK)
        return qualityPlan(info, durationSec, codec, measuredVideoK, audioBitrateK, vbv)
    }

    const rawVideoBitrateK = budgetTotalK - audioBitrateK
    const videoBitrateK = Math.max(MIN_VIDEO_BITRATE_K, rawVideoBitrateK)
    const belowFloor = rawVideoBitrateK < MIN_VIDEO_BITRATE_K

    const steps = downscaleSteps(info)
    const chosen = steps.find((s) => videoBitrateK >= s.needK) ?? steps[steps.length - 1]

    return {
        mode: 'compress',
        durationSec,
        videoBitrateK,
        audioBitrateK,
        scaleHeight: chosen.height === info.height ? null : chosen.height,
        outputFps: chosen.fps,
        downscaled: chosen.height < info.height || chosen.fps !== null,
        underTarget: false,
        belowFloor,
        estimatedBytes: bytesFor(videoBitrateK + audioBitrateK, durationSec)
    }
}

/**
 * The export plan for a fixed quality. There is no budget, so this function
 * guesses the bitrate that the encoder will use. That bitrate depends on the
 * resolution, the frame rate and the CRF, not on the bitrate of the source.
 */
export function planPrecise(
    info: MediaInfo,
    start: number,
    end: number,
    codec: Codec,
    mute: boolean,
    measuredVideoK: number | null = null
): ExportPlan {
    const durationSec = Math.max(0.1, end - start)
    const audioBitrateK = mute || !info.hasAudio ? 0 : PRECISE_AUDIO_K
    return qualityPlan(info, durationSec, codec, measuredVideoK, audioBitrateK, null)
}

/**
 * Rejects a trim or target that is not a valid number or is out of range. The
 * numbers go to the ffmpeg command line and into the size calculation. A NaN
 * would make the estimate wrong without an error, and a negative start time
 * would make ffmpeg fail without a useful message. The estimate and the export
 * both use resolvePlan, so the check is here.
 */
export function validateSpan(
    info: MediaInfo,
    start: number,
    end: number,
    targetBytes: number
): void {
    const numbers = [info.durationSec, start, end, targetBytes]
    if (
        !numbers.every((n) => Number.isFinite(n)) ||
        info.durationSec <= 0 ||
        targetBytes < 0 ||
        start < 0 ||
        start >= info.durationSec ||
        end <= start
    ) {
        throw new Error('That trim region cannot be exported.')
    }
}

/**
 * Rejects a crop that is not inside the frame, is smaller than MIN_CROP, or has
 * a value that is not a multiple of CROP_STEP. The crop goes to ffmpeg as text,
 * so it is checked here and not only in the window. A null crop keeps the whole
 * frame.
 */
export function validateCrop(info: MediaInfo, crop: CropRect | null | undefined): void {
    if (!crop) return
    const { x, y, width, height } = crop
    if (
        ![x, y, width, height].every((n) => Number.isInteger(n) && n % CROP_STEP === 0) ||
        x < 0 ||
        y < 0 ||
        width < MIN_CROP ||
        height < MIN_CROP ||
        x + width > info.width ||
        y + height > info.height
    ) {
        throw new Error('That crop cannot be exported.')
    }
}

/**
 * Rejects a microphone the video cannot provide. Read access to a microphone
 * file is checked in the IPC handlers.
 */
export function validateMic(info: MediaInfo, mic: MicSource | null | undefined): void {
    if (!mic) return
    const ok =
        (mic.kind === 'track' && info.audioTracks === 2) ||
        (mic.kind === 'file' && typeof mic.path === 'string' && mic.path.length > 0)
    if (!ok) throw new Error('That microphone cannot be exported.')
}

/** rejects a volume the sliders cannot set. No volume means the recorded volume. */
export function validateVolume(volume: number | undefined): void {
    if (volume !== undefined && !validVolume(volume)) {
        throw new Error('That volume cannot be exported.')
    }
}

/** rejects a delay the control cannot set. No delay means none. */
export function validateMicDelay(delay: number | undefined): void {
    if (delay !== undefined && !validMicDelay(delay)) {
        throw new Error('That microphone delay cannot be exported.')
    }
}

/** a video with no audio of its own still gets audio from a microphone file. */
export function withMic(info: MediaInfo, mic: MicSource | null | undefined): MediaInfo {
    return mic?.kind === 'file' && !info.hasAudio ? { ...info, hasAudio: true } : info
}

/**
 * The source with the size of the crop. The size estimate and the choice to
 * downscale depend on the resolution, so they use the cropped size.
 */
export function framed(info: MediaInfo, crop: CropRect | null | undefined): MediaInfo {
    return crop ? { ...info, width: crop.width, height: crop.height } : info
}

/**
 * The plan that the window shows and the export uses. When the plan depends on
 * how hard the video is to encode, a sample of the source is encoded first. The
 * estimate and the export both use this function, so the export encodes what
 * the estimate showed.
 *
 * With `measure` false, no sample is encoded. The plan then uses a measurement
 * that is already known, scaled to the crop (see scaledVideoBitrateK). The
 * window uses this while the user changes the crop, so the estimate changes
 * at once.
 */
export async function resolvePlan(
    info: MediaInfo,
    start: number,
    end: number,
    targetBytes: number,
    codec: Codec,
    mute: boolean,
    crop: CropRect | null = null,
    mic: MicSource | null = null,
    measure = true
): Promise<ExportPlan> {
    validateSpan(info, start, end, targetBytes)
    validateCrop(info, crop)
    validateMic(info, mic)
    const frame = framed(withMic(info, mic), crop)
    const durationSec = Math.max(0.1, end - start)
    const guessedBytes = bytesFor(fallbackQualityK(frame, codec) + PRECISE_AUDIO_K, durationSec)
    const worthMeasuring = targetBytes <= 0 || guessedBytes < targetBytes * MEASURE_HEADROOM
    const measured = !worthMeasuring
        ? null
        : measure
          ? await measureVideoBitrateK(info, start, end, codec, crop)
          : scaledVideoBitrateK(info, start, end, codec, crop)

    return targetBytes > 0
        ? planCompress(frame, start, end, targetBytes, codec, mute, measured)
        : planPrecise(frame, start, end, codec, mute, measured)
}
