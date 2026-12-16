import type { MediaInfo } from '@shared/types'
import { ffprobePath } from './paths'
import { run } from './process'

interface ProbeStream {
    codec_type?: string
    codec_name?: string
    width?: number
    height?: number
    duration?: string
    avg_frame_rate?: string
    r_frame_rate?: string
    disposition?: { attached_pic?: number }
    tags?: { rotate?: string }
    side_data_list?: Array<{ rotation?: number }>
}

interface ProbeOutput {
    streams?: ProbeStream[]
    format?: { duration?: string; size?: string }
}

const DEFAULT_FPS = 30

function toFinite(value: string | undefined, fallback: number): number {
    const n = parseFloat(value ?? '')
    return Number.isFinite(n) ? n : fallback
}

/** ffprobe gives a frame rate as a fraction in text, for example "30000/1001". */
function parseRational(value: string | undefined): number {
    const [num, den] = (value ?? '').split('/')
    const n = parseFloat(num)
    const d = den === undefined ? 1 : parseFloat(den)
    if (!Number.isFinite(n) || !Number.isFinite(d) || n <= 0 || d === 0) return 0
    return n / d
}

/**
 * Newer files store the rotation in the Display Matrix side data, and older
 * files in a `rotate` tag. The result is from 0 to 359, so -90 becomes 270. The
 * direction does not matter, because only the width and height change places.
 */
function rotationOf(stream: ProbeStream): number {
    const side = stream.side_data_list?.find((s) => typeof s.rotation === 'number')?.rotation
    const raw = side ?? toFinite(stream.tags?.rotate, 0)
    return ((Math.round(raw) % 360) + 360) % 360
}

/**
 * Changes the ffprobe output into the file description that the app uses.
 *
 * The width and height are as the video shows on screen, not as it is stored.
 * ffmpeg turns a rotated video upright when it decodes it, and the preview does
 * the same. So a portrait clip that is stored as landscape is described as
 * portrait. The frame rate comes from `avg_frame_rate` first. On a variable
 * frame rate source, `r_frame_rate` can be a very large number that is not a
 * real frame rate.
 */
export function toMediaInfo(data: ProbeOutput, input: string): MediaInfo {
    const streams = data.streams ?? []
    // ffprobe shows the cover art of an audio file as a video stream. The open
    // dialog can also give any type of file when the user selects all files.
    const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
    const audioStreams = streams.filter((s) => s.codec_type === 'audio')
    const audio = audioStreams[0]
    if (!video) throw new Error('No video stream found in this file.')

    const durationSec = toFinite(data.format?.duration, toFinite(video.duration, 0))
    if (durationSec <= 0) {
        throw new Error('Could not determine the duration of this file.')
    }

    const rotation = rotationOf(video)
    const swap = rotation === 90 || rotation === 270
    const codedWidth = video.width ?? 0
    const codedHeight = video.height ?? 0

    const fps =
        parseRational(video.avg_frame_rate) || parseRational(video.r_frame_rate) || DEFAULT_FPS

    return {
        path: input,
        durationSec,
        width: swap ? codedHeight : codedWidth,
        height: swap ? codedWidth : codedHeight,
        fps,
        videoCodec: video.codec_name ?? 'unknown',
        audioCodec: audio?.codec_name ?? null,
        hasAudio: Boolean(audio),
        audioTracks: audioStreams.length,
        sizeBytes: parseInt(data.format?.size ?? '0', 10)
    }
}

/**
 * Reads the description of a video file with ffprobe. It uses `-v error` and
 * not `-v quiet`: errors go to stderr, and stdout contains only the JSON. With
 * `-v quiet`, a failed probe gives no reason to the log or to userMessage.
 */
export async function probe(input: string): Promise<MediaInfo> {
    // prettier-ignore
    const out = await run(ffprobePath, [
        '-v', 'error',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        input
    ])

    let data: ProbeOutput
    try {
        data = JSON.parse(out) as ProbeOutput
    } catch {
        throw new Error('The details of this file could not be read.')
    }
    return toMediaInfo(data, input)
}

/** true when the file has at least one audio stream. */
export async function hasAudioStream(input: string): Promise<boolean> {
    try {
        // prettier-ignore
        const out = await run(ffprobePath, [
            '-v', 'error',
            '-select_streams', 'a',
            '-show_entries', 'stream=index',
            '-print_format', 'json',
            input
        ])
        return ((JSON.parse(out) as ProbeOutput).streams ?? []).length > 0
    } catch {
        return false
    }
}
