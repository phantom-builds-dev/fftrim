import { resolve } from 'path'

/**
 * how long a drag of an export stays known after startDrag returns. The drop
 * reaches the window after the drag ends, so a drop of the export back into
 * the app arrives a little later than that.
 */
const GRACE_MS = 1000

let outgoing: string | null = null
let clearTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Runs a drag of an exported video out of the app. On Windows, startDrag
 * returns only when the drop is done, and the app still handles messages while
 * the drag runs. So a drop of the same file into the app can be recognised as
 * this drag and refused, see isDraggingOut.
 */
export function dragOut(file: string, start: () => void): void {
    clearTimeout(clearTimer)
    outgoing = resolve(file)
    try {
        start()
    } finally {
        clearTimer = setTimeout(() => {
            outgoing = null
        }, GRACE_MS)
    }
}

/**
 * true when a dropped file is the export that the user is dragging out of the
 * app. Other files, and the same file dropped later, are not affected.
 */
export function isDraggingOut(file: string): boolean {
    return outgoing !== null && outgoing === resolve(file)
}
