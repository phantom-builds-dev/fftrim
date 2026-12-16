import { describe, it, expect, vi } from 'vitest'
import { thumbnailFilter } from './thumbnail'

vi.mock('../log', () => ({ log: { warn: () => {} } }))
vi.mock('./paths', () => ({ ffmpegPath: 'ffmpeg' }))
vi.mock('./process', () => ({ run: () => Promise.resolve('') }))

const holes = (filter: string): number => filter.split('drawbox=').length - 1

describe('thumbnailFilter', () => {
    it('fills a frame box with the aspect ratio of the video and adds a film strip', () => {
        const f = thumbnailFilter(16 / 9)
        expect(f).toContain('crop=170:96')
        expect(f).toContain('pad=198:96:14:0')
        expect(holes(f)).toBe(12)
    })

    it('keeps a very narrow or very wide video within limits', () => {
        expect(thumbnailFilter(9 / 16)).toContain('crop=54:96')
        expect(thumbnailFilter(32 / 9)).toContain('crop=192:96')
    })

    it('uses 16:9 when the aspect ratio is not a valid number', () => {
        expect(thumbnailFilter(NaN)).toContain('crop=170:96')
        expect(thumbnailFilter(0)).toContain('crop=170:96')
    })
})
