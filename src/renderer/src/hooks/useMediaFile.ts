import { useCallback, useEffect, useState } from 'react'
import type { MediaInfo } from '@shared/types'

export interface MediaFile {
    info: MediaInfo | null
    mediaUrl: string | null
    error: string | null
    previewFailed: boolean
    onPreviewError: () => void
    open: () => Promise<void>
}

/**
 * The open video file. This is the only place where a file path enters the
 * window. The open dialog and drag and drop both use "load".
 */
export function useMediaFile(): MediaFile {
    const [info, setInfo] = useState<MediaInfo | null>(null)
    const [mediaUrl, setMediaUrl] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [previewFailed, setPreviewFailed] = useState(false)

    const fail = useCallback((err: unknown) => {
        setInfo(null)
        setMediaUrl(null)
        setPreviewFailed(false)
        setError(err instanceof Error ? err.message : String(err))
    }, [])

    const load = useCallback(
        async (path: string) => {
            try {
                const meta = await window.api.probe(path)
                setInfo(meta)
                setMediaUrl(window.api.mediaUrl(path))
                setPreviewFailed(false)
                setError(null)
            } catch (err) {
                fail(err)
            }
        },
        [fail]
    )

    /**
     * A dropped file does not go through the open dialog, so it has no read
     * access yet. The probe and the media protocol refuse the path until the
     * main process accepts it.
     */
    const loadDropped = useCallback(
        async (path: string) => {
            try {
                if (!(await window.api.acceptDrop(path))) return
            } catch (err) {
                fail(err)
                return
            }
            await load(path)
        },
        [fail, load]
    )

    const open = useCallback(async () => {
        let path: string | null
        try {
            path = await window.api.openFile()
        } catch (err) {
            fail(err)
            return
        }
        if (path) await load(path)
    }, [fail, load])

    /**
     * ffmpeg reads many more formats than the preview can play. An H.265 mp4,
     * or an avi or wmv file, usually passes the probe but does not play in the
     * preview. Trim and export still work, so this is a note and not an error.
     */
    const onPreviewError = useCallback(() => setPreviewFailed(true), [])

    useEffect(() => {
        const onDrop = (e: DragEvent): void => {
            e.preventDefault()
            const file = e.dataTransfer?.files?.[0]
            if (!file) return
            const path = window.api.pathForFile(file)
            if (path) void loadDropped(path)
        }
        const onDragOver = (e: DragEvent): void => e.preventDefault()

        window.addEventListener('drop', onDrop)
        window.addEventListener('dragover', onDragOver)
        return () => {
            window.removeEventListener('drop', onDrop)
            window.removeEventListener('dragover', onDragOver)
        }
    }, [loadDropped])

    return { info, mediaUrl, error, previewFailed, onPreviewError, open }
}
