import { describe, it, expect, vi, beforeEach } from 'vitest'
import { copyMicTrack, discardMicTrack } from './micTrack'

const run = vi.hoisted(() => vi.fn())

vi.mock('../log', () => ({ log: { warn: () => {} } }))
vi.mock('./paths', () => ({ ffmpegPath: 'ffmpeg' }))
vi.mock('./process', () => ({ run }))
vi.mock('fs', () => ({ rmSync: () => {} }))

beforeEach(() => {
    discardMicTrack()
    run.mockReset()
})

describe('copyMicTrack', () => {
    it('copies a clip once and gives the same copy again', async () => {
        run.mockResolvedValue('')
        const first = await copyMicTrack('C:\\clips\\a.mp4')
        expect(first).toMatch(/fftrim-mic-[0-9a-f]{12}\.m4a$/)
        expect(await copyMicTrack('C:\\clips\\a.mp4')).toBe(first)
        expect(run).toHaveBeenCalledTimes(1)
    })

    it('tries again after a failed copy', async () => {
        run.mockRejectedValueOnce(new Error('locked')).mockResolvedValue('')
        expect(await copyMicTrack('C:\\clips\\a.mp4')).toBeNull()
        expect(await copyMicTrack('C:\\clips\\a.mp4')).toMatch(/\.m4a$/)
        expect(run).toHaveBeenCalledTimes(2)
    })
})
