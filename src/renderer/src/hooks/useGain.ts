import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/** how fast a volume change takes effect. A step change can be heard as a click. */
const GAIN_SMOOTHING_SECONDS = 0.02

let context: AudioContext | null = null

/**
 * An element can be connected to Web Audio only once in its life, so its
 * source node is kept and connected again when the effect runs again.
 */
const sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>()

/**
 * Plays the sound of a media element through a Web Audio gain node, because
 * an element volume cannot go above 1. A `gain` of 1 is the recorded volume.
 * `src` is a dependency because an element can be rendered only once it has a
 * source.
 *
 * The element must have crossOrigin set, because Web Audio plays silence for
 * media from another origin that was not loaded as a CORS request.
 */
export function useGain(
    ref: RefObject<HTMLMediaElement | null>,
    src: string | null,
    gain: number
): void {
    const node = useRef<GainNode | null>(null)

    useEffect(() => {
        const el = ref.current
        if (!el || !src) return
        context ??= new AudioContext()
        const ctx = context
        let source = sources.get(el)
        if (!source) {
            source = ctx.createMediaElementSource(el)
            sources.set(el, source)
        }
        const g = ctx.createGain()
        source.connect(g).connect(ctx.destination)
        node.current = g

        const resume = (): void => {
            if (ctx.state === 'suspended') void ctx.resume()
        }
        el.addEventListener('play', resume)
        return () => {
            el.removeEventListener('play', resume)
            source.disconnect()
            g.disconnect()
            node.current = null
        }
    }, [ref, src])

    useEffect(() => {
        const g = node.current
        if (g) g.gain.setTargetAtTime(gain, g.context.currentTime, GAIN_SMOOTHING_SECONDS)
    }, [gain, src])
}
