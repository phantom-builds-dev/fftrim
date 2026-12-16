import { useCallback, useState } from 'react'
import type { CropRect, MediaInfo } from '@shared/types'
import { adjustCrop, fullFrame, isFullFrame, type CropHandle } from '../lib/crop'

interface CropState {
    info: MediaInfo | null
    rect: CropRect | null
    editing: boolean
    active: CropHandle
}

export interface Crop {
    /** the crop box on screen. It is the whole frame when nothing is cropped. */
    rect: CropRect | null
    /** what the export gets. Null keeps the whole frame. */
    crop: CropRect | null
    editing: boolean
    active: CropHandle
    setRect: (rect: CropRect) => void
    setActive: (handle: CropHandle) => void
    toggleEditing: () => void
    nudge: (dx: number, dy: number) => void
    reset: () => void
}

function initial(info: MediaInfo | null): CropState {
    return { info, rect: info ? fullFrame(info) : null, editing: false, active: 'move' }
}

/**
 * The crop region and crop mode. Like the trim points, they belong to one clip
 * and start again when a new file loads. The arrow keys move the handle that
 * was last dragged.
 */
export function useCrop(info: MediaInfo | null): Crop {
    const [state, setState] = useState<CropState>(() => initial(info))
    const current = state.info === info ? state : initial(info)

    const update = useCallback(
        (fn: (s: CropState) => CropState) =>
            setState((s) => fn(s.info === info ? s : initial(info))),
        [info]
    )

    const setRect = useCallback((rect: CropRect) => update((s) => ({ ...s, rect })), [update])

    const setActive = useCallback(
        (active: CropHandle) => update((s) => ({ ...s, active })),
        [update]
    )

    const toggleEditing = useCallback(
        () => update((s) => ({ ...s, editing: s.info !== null && !s.editing })),
        [update]
    )

    const nudge = useCallback(
        (dx: number, dy: number) =>
            update((s) =>
                s.info && s.rect ? { ...s, rect: adjustCrop(s.rect, s.active, dx, dy, s.info) } : s
            ),
        [update]
    )

    const reset = useCallback(
        () => update((s) => ({ ...s, rect: s.info ? fullFrame(s.info) : null, active: 'move' })),
        [update]
    )

    const { rect } = current
    return {
        rect,
        crop: info && rect && !isFullFrame(rect, info) ? rect : null,
        editing: current.editing,
        active: current.active,
        setRect,
        setActive,
        toggleEditing,
        nudge,
        reset
    }
}
