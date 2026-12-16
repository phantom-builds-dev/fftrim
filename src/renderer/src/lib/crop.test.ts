import { describe, it, expect } from 'vitest'
import type { MediaInfo } from '@shared/types'
import { MIN_CROP } from '@shared/limits'
import { adjustCrop, fullFrame, isFullFrame } from './crop'

function info(overrides: Partial<MediaInfo> = {}): MediaInfo {
    return {
        path: 'C:\\clips\\in.mp4',
        durationSec: 60,
        width: 2560,
        height: 1440,
        fps: 60,
        videoCodec: 'h264',
        audioCodec: 'aac',
        hasAudio: true,
        audioTracks: 1,
        sizeBytes: 100 * 1024 * 1024,
        ...overrides
    }
}

describe('fullFrame', () => {
    it('is the whole frame, rounded down to even', () => {
        expect(fullFrame(info())).toEqual({ x: 0, y: 0, width: 2560, height: 1440 })
        expect(fullFrame(info({ width: 1281, height: 721 }))).toMatchObject({
            width: 1280,
            height: 720
        })
    })

    it('is recognised as no crop', () => {
        expect(isFullFrame(fullFrame(info()), info())).toBe(true)
        expect(isFullFrame({ x: 0, y: 0, width: 2560, height: 1400 }, info())).toBe(false)
    })
})

describe('adjustCrop', () => {
    const full = fullFrame(info())

    it('moves only the edges the handle owns', () => {
        expect(adjustCrop(full, 's', 0, -40, info())).toEqual({
            x: 0,
            y: 0,
            width: 2560,
            height: 1400
        })
        expect(adjustCrop(full, 'nw', 100, 50, info())).toEqual({
            x: 100,
            y: 50,
            width: 2460,
            height: 1390
        })
    })

    it('snaps every value to an even pixel', () => {
        const r = adjustCrop(full, 'se', -33.4, -17.6, info())
        expect([r.x, r.y, r.width, r.height].every((n) => n % 2 === 0)).toBe(true)
    })

    it('keeps the edges inside the frame', () => {
        expect(adjustCrop(full, 'w', -500, 0, info()).x).toBe(0)
        expect(adjustCrop(full, 'e', 500, 0, info()).width).toBe(2560)
    })

    it('stops an edge short of the opposite one', () => {
        const r = adjustCrop(full, 'e', -5000, 0, info())
        expect(r).toMatchObject({ x: 0, width: MIN_CROP })
    })

    it('moves the whole box without resizing it, and not past the frame', () => {
        const box = { x: 100, y: 100, width: 1280, height: 720 }
        expect(adjustCrop(box, 'move', 40, -20, info())).toEqual({ ...box, x: 140, y: 80 })
        expect(adjustCrop(box, 'move', 5000, 5000, info())).toEqual({
            ...box,
            x: 1280,
            y: 720
        })
    })
})
