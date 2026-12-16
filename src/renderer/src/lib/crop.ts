import type { CropRect, MediaInfo } from '@shared/types'
import { CROP_STEP, MIN_CROP } from '@shared/limits'

export type CropHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' | 'move'

/** how far one arrow key press with Shift moves a crop edge, in source pixels. */
export const CROP_STEP_FAR = 10

const floorStep = (n: number): number => Math.floor(n / CROP_STEP) * CROP_STEP
const snap = (n: number): number => Math.round(n / CROP_STEP) * CROP_STEP
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/** the whole frame, with the width and height rounded down to even numbers. */
export function fullFrame(info: MediaInfo): CropRect {
    return { x: 0, y: 0, width: floorStep(info.width), height: floorStep(info.height) }
}

export function isFullFrame(rect: CropRect, info: MediaInfo): boolean {
    const full = fullFrame(info)
    return rect.x === 0 && rect.y === 0 && rect.width === full.width && rect.height === full.height
}

/**
 * The crop after one handle moves by dx, dy source pixels. During a drag, dx
 * and dy are the distance from where the drag started, so rounding to the crop
 * step does not build up as the pointer moves.
 */
export function adjustCrop(
    from: CropRect,
    handle: CropHandle,
    dx: number,
    dy: number,
    info: MediaInfo
): CropRect {
    const { width: maxW, height: maxH } = fullFrame(info)

    if (handle === 'move') {
        return {
            ...from,
            x: clamp(snap(from.x + dx), 0, maxW - from.width),
            y: clamp(snap(from.y + dy), 0, maxH - from.height)
        }
    }

    let left = from.x
    let top = from.y
    let right = from.x + from.width
    let bottom = from.y + from.height
    if (handle.includes('w')) left = clamp(snap(left + dx), 0, right - MIN_CROP)
    if (handle.includes('e')) right = clamp(snap(right + dx), left + MIN_CROP, maxW)
    if (handle.includes('n')) top = clamp(snap(top + dy), 0, bottom - MIN_CROP)
    if (handle.includes('s')) bottom = clamp(snap(bottom + dy), top + MIN_CROP, maxH)
    return { x: left, y: top, width: right - left, height: bottom - top }
}
