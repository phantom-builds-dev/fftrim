import { useCallback, useEffect, useRef, useState } from 'react'
import type { Codec, CropRect, ExportPlan, MediaInfo, MicSource } from '@shared/types'
import { MIN_TRIM } from './useTrim'

export interface ExportStatus {
    kind: 'error' | 'done'
    text: string
    output?: string
    /** a film-strip thumbnail of the saved video, for the drag tile. */
    thumbnail?: string | null
    /** the export settings of the saved video, see exportKey. */
    key?: string
    logged?: boolean
}

export interface SavedExport {
    output: string
    thumbnail: string | null
}

export interface Export {
    plan: ExportPlan | null
    estimating: boolean
    exporting: boolean
    progress: number
    status: ExportStatus | null
    /**
     * the last export, while no export setting has changed since and the file
     * still exists. It takes the place of the export button.
     */
    saved: SavedExport | null
    /** checks again that the saved video still exists. */
    checkSaved: () => void
    run: () => Promise<void>
    cancel: () => void
}

/** a plan can encode a sample of the source, so it waits until a drag stops. */
const PLAN_DEBOUNCE_MS = 300

/** the wait before a plan that encodes no sample, so the estimate follows a crop drag. */
const QUICK_PLAN_DEBOUNCE_MS = 50

/** how long a plan can take before the window shows that it is working. */
const SLOW_PLAN_MS = 500

interface Args {
    info: MediaInfo | null
    start: number
    end: number
    targetBytes: number
    compressing: boolean
    belowMinimum: boolean
    codec: Codec
    mute: boolean
    crop: CropRect | null
    /** true while crop mode is open. The estimate then encodes no sample. */
    cropping: boolean
    mic: MicSource | null
    /** the volumes are in percent. They do not change the plan, so only the export gets them. */
    gameVolume: number
    micVolume: number
    /** in milliseconds. Like the volumes, only the export gets it. */
    micDelay: number
}

/**
 * The size estimate and the export.
 *
 * While a trim or crop handle moves, the last estimate stays on screen, because
 * the next one is close to it. A change of target, codec, mute or microphone
 * gives a very different result. The old estimate is then removed, and the
 * window shows that a new one is being calculated.
 *
 * While crop mode is open, the estimate encodes no sample. It scales the last
 * measurement to the crop size, so it follows the crop box at once. When crop
 * mode closes, the final crop is measured.
 *
 * When the target is below the minimum, no plan is made and the export does
 * not start. Each change starts the wait before planning again, and the timer
 * for the working note too. So the note shows only after the trim stops moving.
 *
 * After an export, the same settings cannot be exported again: the saved video
 * takes the place of the export button. A change of any export setting brings
 * the button back, and changing it back shows the saved video again. The
 * button also comes back when the saved file is moved or deleted, and the saved
 * video comes back when the file does. This is checked when the window gets
 * focus and when the pointer moves onto the saved video, because the file can
 * change only in another app.
 */
export function useExport({
    info,
    start,
    end,
    targetBytes,
    compressing,
    belowMinimum,
    codec,
    mute,
    crop,
    cropping,
    mic,
    gameVolume,
    micVolume,
    micDelay
}: Args): Export {
    const [planned, setPlanned] = useState<{
        info: MediaInfo
        key: string
        plan: ExportPlan
    } | null>(null)
    const [recorded, setRecorded] = useState<{
        info: MediaInfo | null
        status: ExportStatus
    } | null>(null)
    const [exporting, setExporting] = useState(false)
    const [estimating, setEstimating] = useState(false)
    const [progress, setProgress] = useState(0)
    /** a saved video that was found to be moved or deleted. */
    const [gone, setGone] = useState<string | null>(null)

    /**
     * true from the start of an export, including while the save dialog is
     * open. The exporting flag is set only after the save dialog closes, and
     * this stops a second Enter from opening a second dialog.
     */
    const busy = useRef(false)
    const micKey = mic?.kind === 'file' ? mic.path : (mic?.kind ?? '')
    const planKey = `${compressing ? targetBytes : 0}|${codec}|${mute}|${micKey}`
    const planning = info !== null && !belowMinimum
    const current = planned?.info === info && planned.key === planKey
    const plan = planning && current ? planned.plan : null
    const status = recorded?.info === info ? recorded.status : null

    /** everything that changes the exported file, except where it is saved. */
    const exportKey = JSON.stringify([
        info?.path,
        start,
        end,
        compressing ? targetBytes : 0,
        codec,
        mute,
        crop,
        mic,
        gameVolume,
        micVolume,
        micDelay
    ])
    /** the last export, if no export setting has changed since. It can be gone. */
    const lastOutput =
        status?.kind === 'done' && status.output && status.key === exportKey ? status.output : null
    const saved: SavedExport | null =
        lastOutput && lastOutput !== gone
            ? { output: lastOutput, thumbnail: status?.thumbnail ?? null }
            : null
    const savedOutput = saved?.output ?? null

    const setStatus = useCallback(
        (s: ExportStatus | null) => setRecorded(s ? { info, status: s } : null),
        [info]
    )

    const checkSaved = useCallback(() => {
        if (!lastOutput) return
        window.api
            .exportExists(lastOutput)
            .catch(() => false)
            .then((exists) => setGone((g) => (exists ? (g === lastOutput ? null : g) : lastOutput)))
    }, [lastOutput])

    useEffect(() => {
        window.addEventListener('focus', checkSaved)
        return () => window.removeEventListener('focus', checkSaved)
    }, [checkSaved])

    useEffect(() => {
        if (!planning || !info) return
        let stale = false
        const slow = setTimeout(() => !stale && setEstimating(true), SLOW_PLAN_MS)
        const debounce = setTimeout(
            () => {
                window.api
                    .plan({
                        info,
                        start,
                        end,
                        targetBytes: compressing ? targetBytes : 0,
                        codec,
                        mute,
                        crop,
                        mic,
                        measure: !cropping
                    })
                    .then((p) => {
                        if (!stale) setPlanned({ info, key: planKey, plan: p })
                    })
                    .catch(() => {
                        if (!stale) setPlanned(null)
                    })
                    .finally(() => {
                        if (stale) return
                        clearTimeout(slow)
                        setEstimating(false)
                    })
            },
            cropping ? QUICK_PLAN_DEBOUNCE_MS : PLAN_DEBOUNCE_MS
        )

        return () => {
            stale = true
            clearTimeout(slow)
            clearTimeout(debounce)
            setEstimating(false)
        }
    }, [
        info,
        start,
        end,
        targetBytes,
        compressing,
        codec,
        mute,
        crop,
        cropping,
        mic,
        planning,
        planKey
    ])

    useEffect(() => window.api.onProgress(setProgress), [])

    const run = useCallback(async () => {
        if (!info || exporting || busy.current || savedOutput) return

        if (end - start < MIN_TRIM - 0.001) {
            setStatus({ kind: 'error', text: `Trim region must be at least ${MIN_TRIM}s.` })
            return
        }
        if (belowMinimum) return

        const mode = compressing ? 'compress' : 'trim'
        busy.current = true
        try {
            const output = await window.api.chooseSavePath(info.path, mode)
            if (!output) return

            setExporting(true)
            setProgress(0)
            setStatus(null)
            const res = await window.api.runExport(
                {
                    input: info.path,
                    output,
                    start,
                    end,
                    mode,
                    targetBytes: compressing ? targetBytes : undefined,
                    codec,
                    mute,
                    crop,
                    mic,
                    gameVolume,
                    micVolume,
                    micDelay
                },
                info
            )
            if (res.ok) {
                setStatus({
                    kind: 'done',
                    text: `Saved ${output}`,
                    output,
                    thumbnail: res.thumbnail,
                    key: exportKey
                })
                setGone(null)
            } else if (!res.cancelled)
                setStatus({ kind: 'error', text: res.error ?? 'Export failed.', logged: true })
        } catch (err) {
            setStatus({
                kind: 'error',
                text: err instanceof Error ? err.message : String(err),
                logged: true
            })
        } finally {
            busy.current = false
            setExporting(false)
            setProgress(0)
        }
    }, [
        info,
        exporting,
        start,
        end,
        compressing,
        belowMinimum,
        targetBytes,
        codec,
        mute,
        crop,
        mic,
        gameVolume,
        micVolume,
        micDelay,
        savedOutput,
        exportKey,
        setStatus
    ])

    const cancel = useCallback(() => window.api.cancelExport(), [])

    return { plan, estimating, exporting, progress, status, saved, checkSaved, run, cancel }
}
