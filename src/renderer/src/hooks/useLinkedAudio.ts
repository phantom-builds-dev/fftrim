import { useEffect } from 'react'
import type { RefObject } from 'react'

/**
 * how far the audio may drift from the video before it is put back in sync.
 * People notice sound that comes before the picture from about 45 ms.
 */
const DRIFT_SECONDS = 0.03

const VIDEO_EVENTS = [
    'play',
    'playing',
    'pause',
    'waiting',
    'seeking',
    'seeked',
    'ratechange',
    'timeupdate'
] as const

/**
 * Keeps an audio element in sync with a video element: it plays, pauses, seeks
 * and changes speed with the video. When `on` is false the audio stays paused.
 * `src` is a dependency because the audio element only exists once it has a
 * source.
 *
 * A positive `delaySec` plays the audio later than the video, a negative one
 * earlier. While the delay reaches back before the start of the audio, the
 * audio waits. A timer starts it, because timeupdate fires only about four
 * times a second.
 */
export function useLinkedAudio(
    videoRef: RefObject<HTMLVideoElement | null>,
    audioRef: RefObject<HTMLAudioElement | null>,
    src: string | null,
    on: boolean,
    delaySec: number
): void {
    useEffect(() => {
        const v = videoRef.current
        const a = audioRef.current
        if (!v || !a || !src) return
        if (!on) {
            a.pause()
            return
        }

        let startTimer: ReturnType<typeof setTimeout> | undefined
        const follow = (): void => {
            clearTimeout(startTimer)
            a.playbackRate = v.playbackRate
            const running =
                !v.paused && !v.seeking && v.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA
            const target = v.currentTime - delaySec

            if (target < 0) {
                if (!a.paused) a.pause()
                if (a.currentTime !== 0 && !a.seeking) a.currentTime = 0
                if (running) startTimer = setTimeout(follow, (-target / v.playbackRate) * 1000)
                return
            }

            if (!a.seeking && Math.abs(a.currentTime - target) > DRIFT_SECONDS) {
                a.currentTime = target
            }
            if (!running) a.pause()
            else if (a.paused) void a.play().catch(() => {})
        }

        for (const e of VIDEO_EVENTS) v.addEventListener(e, follow)
        follow()
        return () => {
            clearTimeout(startTimer)
            for (const e of VIDEO_EVENTS) v.removeEventListener(e, follow)
            a.pause()
        }
    }, [videoRef, audioRef, src, on, delaySec])
}
