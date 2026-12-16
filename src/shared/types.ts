export interface MediaInfo {
    path: string
    durationSec: number
    width: number
    height: number
    fps: number
    videoCodec: string
    audioCodec: string | null
    hasAudio: boolean
    audioTracks: number
    sizeBytes: number
}

/**
 * The microphone of a game clip. NVIDIA ShadowPlay writes it as the second
 * audio track of the video. AMD Adrenalin writes it to an m4a file beside the
 * video.
 */
export type MicSource = { kind: 'track' } | { kind: 'file'; path: string }

export type Codec = 'h264' | 'h265'

/** The two documents the About panel can open, as shipped under resources/licenses/. */
export type LicenseDoc = 'license' | 'notices'

export type TargetMode = 'none' | '20' | '50' | '100' | '500' | 'custom'

/** A region of the frame in source pixels, with a rotated video turned upright. */
export interface CropRect {
    x: number
    y: number
    width: number
    height: number
}

export interface ExportOptions {
    input: string
    output: string
    start: number
    end: number
    mode: 'trim' | 'compress'
    targetBytes?: number
    codec?: Codec
    mute?: boolean
    crop?: CropRect | null
    /** the microphone to mix in, or null for none. */
    mic?: MicSource | null
    /** the volume of the video's own audio in percent. 100 is the recorded volume. */
    gameVolume?: number
    /** the microphone volume in percent. 100 is the recorded volume. */
    micVolume?: number
    /** in milliseconds. A positive delay plays the microphone later, a negative one earlier. */
    micDelay?: number
}

export interface ExportPlan {
    mode: 'trim' | 'compress'
    durationSec: number
    videoBitrateK?: number
    audioBitrateK?: number
    scaleHeight?: number | null
    /** the lowered frame rate, or null to keep the source frame rate. */
    outputFps?: number | null
    /** true when the picture is smaller or the frame rate is lower than the source. */
    downscaled?: boolean
    underTarget?: boolean
    belowFloor?: boolean
    estimatedBytes?: number
    measured?: boolean
    crf?: number
    gop?: number
    maxrateK?: number | null
    bufsizeK?: number | null
}

export interface PlanArgs {
    info: MediaInfo
    start: number
    end: number
    targetBytes: number
    codec: Codec
    mute: boolean
    crop: CropRect | null
    mic: MicSource | null
    /**
     * false while the user changes the crop. The plan then encodes no sample
     * and uses a known measurement, scaled to the crop.
     */
    measure: boolean
}

/**
 * The result of looking for a microphone file next to a video. `otherM4a` is
 * true when the folder has m4a files that do not match the video's name.
 */
export interface MicSearch {
    file: string | null
    otherM4a: boolean
}

export interface SaveArgs {
    input: string
    mode: 'trim' | 'compress'
}

export interface ExportArgs {
    opts: ExportOptions
    info: MediaInfo
}

export type ExportResult =
    | {
          ok: true
          output: string
          /** a film-strip thumbnail of the export, or null when it could not be made. */
          thumbnail: string | null
      }
    | { ok: false; error: string; cancelled: boolean }
