import type { ExportOptions, MediaInfo, MicSource } from '@shared/types'

export interface AudioArgs {
    /** inputs that come after the source. */
    inputs: string[]
    /** maps, filters and codec options for the output. */
    output: string[]
}

/**
 * Lines a track up with the start of the clip. A track can start later than the
 * video, and amix starts every input at once, so the gap before the first
 * sample is filled with silence first.
 */
const ALIGN = 'aresample=async=1:first_pts=0'

/**
 * Keeps the peaks of the exported audio below about -1 dB. Two loud tracks
 * mixed together, or a volume above 100%, can go above full scale, and that
 * part of the sound is clipped. `level=0` stops the limiter from making the
 * audio louder. `latency=1` removes the delay of its lookahead, so the audio
 * stays in sync with the video.
 */
const LIMIT = 'alimiter=limit=0.891:level=0:latency=1'

const seconds = (s: number): string => String(Math.round(s * 1000) / 1000)

const volume = (percent: number | undefined): string[] =>
    (percent ?? 100) === 100 ? [] : [`volume=${(percent ?? 100) / 100}`]

/** the volume of a track that is not mixed. Only a volume above 100% can clip. */
const volumeAlone = (percent: number | undefined): string[] =>
    (percent ?? 100) > 100 ? [...volume(percent), LIMIT] : volume(percent)

/**
 * Where the microphone is read from. A delay moves the point the microphone is
 * read from, so a delayed microphone still has sound at the start of the clip.
 * Only a delay that goes back past the start of the recording becomes silence.
 * A ShadowPlay track is read from a second copy of the source for this, because
 * one input has one start point.
 */
function micInput(
    opts: ExportOptions,
    mic: MicSource
): { inputs: string[]; stream: string; steps: string[] } {
    const delaySec = (opts.micDelay ?? 0) / 1000
    if (mic.kind === 'track' && delaySec === 0) {
        return { inputs: [], stream: '0:a:1', steps: [ALIGN] }
    }

    const from = opts.start - delaySec
    const silenceMs = Math.round(Math.max(0, -from) * 1000)
    return {
        inputs: [
            '-ss',
            seconds(Math.max(0, from)),
            '-i',
            mic.kind === 'file' ? mic.path : opts.input
        ],
        stream: mic.kind === 'file' ? '1:a:0' : '1:a:1',
        steps: [ALIGN, ...(silenceMs > 0 ? [`adelay=delays=${silenceMs}:all=1`] : [])]
    }
}

/**
 * The audio part of an export command. The game audio is the first audio
 * track of the video. With a microphone, the game audio and the microphone are
 * mixed into one track. Without one, only the game audio is kept. Each of them
 * gets the volume the user set, and the microphone gets the delay the user set.
 * "0:V:0" is the first video stream that is not cover art.
 *
 * A microphone file starts at the same time as its video, so it is read from
 * the same start point, moved by the delay.
 */
export function audioArgs(opts: ExportOptions, info: MediaInfo, bitrateK: number): AudioArgs {
    const mic = opts.mic ?? null
    if (opts.mute || (!info.hasAudio && mic?.kind !== 'file')) {
        return { inputs: [], output: ['-an'] }
    }

    const codec = ['-c:a', 'aac', '-b:a', `${bitrateK}k`]
    const filters: string[] = []

    /** the stream after its filters, as a pad. With no filters, the stream itself. */
    const chain = (stream: string, steps: string[], label: string): string => {
        if (steps.length === 0) return `[${stream}]`
        filters.push(`[${stream}]${steps.join(',')}[${label}]`)
        return `[${label}]`
    }

    const finish = (inputs: string[], out: string): AudioArgs =>
        filters.length === 0
            ? { inputs, output: ['-map', '0:V:0', '-map', out.slice(1, -1), ...codec] }
            : {
                  inputs,
                  output: [
                      '-filter_complex',
                      filters.join(';'),
                      '-map',
                      '0:V:0',
                      '-map',
                      out,
                      ...codec
                  ]
              }

    if (mic === null) {
        return finish([], chain('0:a:0', volumeAlone(opts.gameVolume), 'game'))
    }

    const { inputs, stream, steps } = micInput(opts, mic)
    if (!info.hasAudio) {
        return finish(inputs, chain(stream, [...steps, ...volumeAlone(opts.micVolume)], 'mic'))
    }

    const gamePad = chain('0:a:0', [ALIGN, ...volume(opts.gameVolume)], 'game')
    const micPad = chain(stream, [...steps, ...volume(opts.micVolume)], 'mic')
    filters.push(`${gamePad}${micPad}amix=inputs=2:duration=longest:normalize=0,${LIMIT}[mix]`)
    return finish(inputs, '[mix]')
}
