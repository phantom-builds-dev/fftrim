import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MediaInfo, MicSearch, MicSource } from '@shared/types'

interface MicState {
    info: MediaInfo | null
    /** null until the search has finished. */
    search: MicSearch | null
    chosen: string | null
    /** a temporary copy of a ShadowPlay microphone track, for the preview. */
    trackCopy: string | null
    enabled: boolean
    error: string | null
}

export interface Mic {
    /** where the microphone is, or null when the clip has none. */
    source: MicSource | null
    /** true when the user can pick a microphone file by hand. */
    canChoose: boolean
    enabled: boolean
    error: string | null
    /** the microphone the export gets, or null when it is off. */
    mic: MicSource | null
    /** the microphone audio for the preview, or null until it is ready. */
    previewUrl: string | null
    setEnabled: (enabled: boolean) => void
    choose: () => Promise<void>
}

function initial(info: MediaInfo | null): MicState {
    return { info, search: null, chosen: null, trackCopy: null, enabled: true, error: null }
}

/**
 * The microphone of a game clip. A video with exactly two audio tracks is a
 * ShadowPlay clip, and the second track is the microphone. For other videos,
 * an AMD Adrenalin m4a file next to the video is used if one is found.
 *
 * The microphone is on by default and resets when another clip is opened.
 */
export function useMic(info: MediaInfo | null): Mic {
    const [state, setState] = useState<MicState>(() => initial(info))
    const current = state.info === info ? state : initial(info)
    const shadowPlay = info?.audioTracks === 2

    const update = useCallback(
        (fn: (s: MicState) => MicState) => setState((s) => fn(s.info === info ? s : initial(info))),
        [info]
    )

    useEffect(() => {
        if (!info) return
        let stale = false
        if (info.audioTracks === 2) {
            window.api
                .copyMicTrack(info.path)
                .catch(() => null)
                .then((trackCopy) => {
                    if (!stale) update((s) => ({ ...s, trackCopy }))
                })
        } else {
            window.api
                .findMicFile(info.path)
                .catch((): MicSearch => ({ file: null, otherM4a: false }))
                .then((search) => {
                    if (!stale) update((s) => ({ ...s, search }))
                })
        }
        return () => {
            stale = true
        }
    }, [info, update])

    const setEnabled = useCallback(
        (enabled: boolean) => update((s) => ({ ...s, enabled })),
        [update]
    )

    const choose = useCallback(async () => {
        if (!info) return
        try {
            const path = await window.api.chooseMicFile(info.path)
            if (path) update((s) => ({ ...s, chosen: path, enabled: true, error: null }))
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            const error = message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
            update((s) => ({ ...s, error }))
        }
    }, [info, update])

    const file = current.chosen ?? current.search?.file ?? null
    const source = useMemo<MicSource | null>(() => {
        if (shadowPlay) return { kind: 'track' }
        return file ? { kind: 'file', path: file } : null
    }, [shadowPlay, file])

    const { search, trackCopy, enabled, error } = current
    const previewFile = shadowPlay ? trackCopy : file
    return {
        source,
        canChoose: !shadowPlay && search !== null && (file !== null || search.otherM4a),
        enabled,
        error,
        mic: enabled ? source : null,
        previewUrl: previewFile ? window.api.mediaUrl(previewFile) : null,
        setEnabled,
        choose
    }
}
