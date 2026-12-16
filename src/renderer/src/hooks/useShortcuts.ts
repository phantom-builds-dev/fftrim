import { useEffect, useRef } from 'react'
import { CROP_STEP } from '@shared/limits'
import { SKIP_SECONDS } from './usePlayback'
import { CROP_STEP_FAR } from '../lib/crop'

export interface ShortcutHandlers {
    cropping: boolean
    onTogglePlay: () => void
    onSkip: (delta: number) => void
    onStepFrame: (frames: number) => void
    onSetStart: () => void
    onSetEnd: () => void
    onExport: () => void
    onToggleControls: () => void
    onToggleCrop: () => void
    onNudgeCrop: (dx: number, dy: number) => void
}

const TEXT_ENTRY = /^(INPUT|TEXTAREA|SELECT)$/

const REPEATABLE = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ',', '.'])

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    return TEXT_ENTRY.test(target.tagName) || target.isContentEditable
}

/**
 * The keyboard shortcuts. They work when a file is open and no input has focus.
 *
 * In crop mode the arrow keys move a crop edge instead of the playhead, and
 * Enter finishes the crop instead of starting an export.
 */
export function useShortcuts(enabled: boolean, handlers: ShortcutHandlers): void {
    const ref = useRef(handlers)

    useEffect(() => {
        ref.current = handlers
    })

    useEffect(() => {
        if (!enabled) return

        const onKeyDown = (e: KeyboardEvent): void => {
            if (e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target)) return
            if (e.repeat && !REPEATABLE.has(e.key)) return

            const h = ref.current
            const step = e.shiftKey ? CROP_STEP_FAR : CROP_STEP
            switch (e.key.toLowerCase()) {
                case ' ':
                    h.onTogglePlay()
                    break
                case 'arrowleft':
                    if (h.cropping) h.onNudgeCrop(-step, 0)
                    else h.onSkip(-SKIP_SECONDS)
                    break
                case 'arrowright':
                    if (h.cropping) h.onNudgeCrop(step, 0)
                    else h.onSkip(SKIP_SECONDS)
                    break
                case 'arrowup':
                    if (!h.cropping) return
                    h.onNudgeCrop(0, -step)
                    break
                case 'arrowdown':
                    if (!h.cropping) return
                    h.onNudgeCrop(0, step)
                    break
                case ',':
                    h.onStepFrame(-1)
                    break
                case '.':
                    h.onStepFrame(1)
                    break
                case 'i':
                    h.onSetStart()
                    break
                case 'o':
                    h.onSetEnd()
                    break
                case 'f':
                    h.onToggleControls()
                    break
                case 'c':
                    h.onToggleCrop()
                    break
                case 'enter':
                    if (h.cropping) h.onToggleCrop()
                    else h.onExport()
                    break
                default:
                    return
            }

            e.preventDefault()

            const active = document.activeElement
            if (active instanceof HTMLElement && active.tagName === 'BUTTON') active.blur()
        }

        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [enabled])
}
