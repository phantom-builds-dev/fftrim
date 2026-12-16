import { describe, it, expect } from 'vitest'
import { sameFile } from './sameFile'

describe('sameFile', () => {
    it('finds the same file through a different path', () => {
        expect(sameFile('clips/a.mp4', 'clips/../clips/a.mp4')).toBe(true)
        expect(sameFile('clips/a.mp4', 'clips/b.mp4')).toBe(false)
    })

    it('ignores letter case only on Windows', () => {
        expect(sameFile('clips/A_mic.M4A', 'clips/a_mic.m4a', 'win32')).toBe(true)
        expect(sameFile('clips/A_mic.M4A', 'clips/a_mic.m4a', 'linux')).toBe(false)
    })
})
