import { describe, it, expect, vi } from 'vitest'
import type { MediaInfo } from '@shared/types'
import { measureVideoBitrateK, scaledVideoBitrateK } from './sample'

vi.mock('../log', () => ({ log: { warn: () => {} } }))
vi.mock('./paths', () => ({ ffmpegPath: 'ffmpeg' }))
vi.mock('./process', () => ({
    run: () => Promise.resolve(''),
    isCancelled: () => false,
    TimeoutError: class extends Error {}
}))
// 500 000 bytes for a 4-second sample is 1000 kbps.
vi.mock('fs/promises', () => ({
    stat: () => Promise.resolve({ size: 500_000 }),
    rm: () => Promise.resolve()
}))

const info: MediaInfo = {
    path: 'C:\\clips\\in.mp4',
    durationSec: 600,
    width: 1920,
    height: 1080,
    fps: 60,
    videoCodec: 'h264',
    audioCodec: 'aac',
    hasAudio: true,
    audioTracks: 1,
    sizeBytes: 100 * 1024 * 1024
}

describe('scaledVideoBitrateK', () => {
    it('scales the last measurement of the region by the number of pixels', async () => {
        expect(scaledVideoBitrateK(info, 0, 4, 'h264')).toBeNull()

        expect(await measureVideoBitrateK(info, 0, 4, 'h264')).toBe(1000)
        expect(scaledVideoBitrateK(info, 0, 4, 'h264')).toBe(1000)
        expect(
            scaledVideoBitrateK(info, 0, 4, 'h264', { x: 0, y: 0, width: 960, height: 1080 })
        ).toBe(500)
    })

    it('uses only a measurement of the same region, file and encoder', () => {
        expect(scaledVideoBitrateK(info, 300, 304, 'h264')).toBeNull()
        expect(scaledVideoBitrateK(info, 0, 4, 'h265')).toBeNull()
        expect(scaledVideoBitrateK({ ...info, path: 'C:\\clips\\other.mp4' }, 0, 4, 'h264')).toBe(
            null
        )
    })
})
