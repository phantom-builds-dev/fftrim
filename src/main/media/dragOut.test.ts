import { describe, it, expect, vi, afterEach } from 'vitest'
import { dragOut, isDraggingOut } from './dragOut'

const EXPORT = 'C:\\clips\\out.mp4'

afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
})

describe('dragOut', () => {
    it('refuses a drop of the dragged export while the drag runs', () => {
        vi.useFakeTimers()
        let during = false
        dragOut(EXPORT, () => {
            during = isDraggingOut(EXPORT)
        })
        expect(during).toBe(true)
    })

    it('still refuses the drop just after the drag ends, then allows it again', () => {
        vi.useFakeTimers()
        dragOut(EXPORT, () => {})
        expect(isDraggingOut(EXPORT)).toBe(true)
        vi.advanceTimersByTime(999)
        expect(isDraggingOut(EXPORT)).toBe(true)
        vi.advanceTimersByTime(1)
        expect(isDraggingOut(EXPORT)).toBe(false)
    })

    it('never refuses another file', () => {
        vi.useFakeTimers()
        dragOut(EXPORT, () => {
            expect(isDraggingOut('C:\\clips\\new.mp4')).toBe(false)
        })
        expect(isDraggingOut('C:\\clips\\new.mp4')).toBe(false)
    })

    it('ends the refusal also when the drag throws', () => {
        vi.useFakeTimers()
        expect(() =>
            dragOut(EXPORT, () => {
                throw new Error('no drag')
            })
        ).toThrow()
        vi.advanceTimersByTime(1000)
        expect(isDraggingOut(EXPORT)).toBe(false)
    })
})
