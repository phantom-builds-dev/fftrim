import { describe, it, expect, vi } from 'vitest'
import { isTempFileName } from './tempFiles'

vi.mock('../log', () => ({ log: { info: () => {}, warn: () => {} } }))

describe('isTempFileName', () => {
    it('matches the temporary files FFtrim writes', () => {
        for (const name of [
            'fftrim-mic-0123456789ab.m4a',
            'fftrim-sample-0123456789ab.mp4',
            'fftrim-thumb-0123456789ab.png',
            'fftrim-0123456789ab.log',
            'fftrim-0123456789ab.log.cutree',
            'fftrim-0123456789ab-0.log',
            'fftrim-0123456789ab-0.log.mbtree'
        ]) {
            expect(isTempFileName(name)).toBe(true)
        }
    })

    it('leaves other files alone', () => {
        for (const name of [
            'fftrim-settings.json',
            'fftrim-mic-0123.m4a',
            'fftrim-0123456789AB.log',
            'my-fftrim-0123456789ab.log',
            'fftrim-0123456789abc.log',
            'other.tmp'
        ]) {
            expect(isTempFileName(name)).toBe(false)
        }
    })
})
