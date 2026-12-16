import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { findMicFile, micCandidates } from './mic'
import { isReadAllowed } from './access'

const VIDEO = 'D:/Clips/Replay_2026.12.03-20.15.mp4'

describe('micCandidates', () => {
    it('takes an m4a with the video name, then one with a suffix', () => {
        const names = [
            'Replay_2026.12.03-20.15_mic.m4a',
            'Replay_2026.12.03-20.15.mp4',
            'Replay_2026.12.03-20.15.M4A'
        ]
        expect(micCandidates(VIDEO, names)).toEqual([
            'Replay_2026.12.03-20.15.M4A',
            'Replay_2026.12.03-20.15_mic.m4a'
        ])
    })

    it('ignores other clips, other formats and names that only start the same', () => {
        expect(
            micCandidates(VIDEO, [
                'Replay_2026.12.03-20.16.m4a',
                'Replay_2026.12.03-20.15.wav',
                'Replay_2026.12.03-20.150.m4a'
            ])
        ).toEqual([])
    })
})

describe('findMicFile', () => {
    let dir = ''
    const touch = (name: string): string => {
        const path = join(dir, name)
        writeFileSync(path, 'not really audio')
        return path
    }

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'fftrim-mic-'))
    })

    afterEach(() => {
        rmSync(dir, { recursive: true, force: true })
    })

    it('grants read access to the file it finds', async () => {
        const video = touch('clip.mp4')
        const mic = touch('clip.m4a')
        expect(await findMicFile(video, async () => true)).toEqual({ file: mic, otherM4a: false })
        expect(isReadAllowed(mic)).toBe(true)
    })

    it('skips a match with no audio, and reports the other m4a files', async () => {
        const video = touch('clip.mp4')
        const silent = touch('clip.m4a')
        touch('other.m4a')
        expect(await findMicFile(video, async () => false)).toEqual({
            file: null,
            otherM4a: true
        })
        expect(isReadAllowed(silent)).toBe(false)
    })

    it('finds nothing in a folder with no m4a files', async () => {
        expect(await findMicFile(touch('clip.mp4'), async () => true)).toEqual({
            file: null,
            otherM4a: false
        })
    })
})
