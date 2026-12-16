import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS, sanitizeSettings } from './settings'

describe('sanitizeSettings', () => {
    it('accepts a well formed set of settings', () => {
        const s = {
            targetMode: '20',
            customMB: '12',
            codec: 'h265',
            outputDir: 'C:\\out',
            panelCollapsed: true,
            micVolume: 150,
            micDelay: -250
        }
        expect(sanitizeSettings(s)).toEqual(s)
    })

    it('drops a remembered input folder left over from an older version', () => {
        expect(sanitizeSettings({ inputDir: 'C:\\clips' })).toEqual(DEFAULT_SETTINGS)
    })

    it('falls back to defaults for missing, unknown or wrongly typed fields', () => {
        expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
        expect(sanitizeSettings({})).toEqual(DEFAULT_SETTINGS)
        expect(sanitizeSettings({ targetMode: '17', codec: 'av1' })).toEqual(DEFAULT_SETTINGS)
        expect(sanitizeSettings({ customMB: 50 }).customMB).toBe(DEFAULT_SETTINGS.customMB)
    })

    it('keeps the 10 MB preset of version 1.0 as a custom size', () => {
        expect(sanitizeSettings({ targetMode: '10', customMB: '25', codec: 'h265' })).toEqual({
            ...DEFAULT_SETTINGS,
            targetMode: 'custom',
            customMB: '10',
            codec: 'h265'
        })
    })

    it('rejects a custom size that is not a positive number', () => {
        expect(sanitizeSettings({ customMB: '0' }).customMB).toBe(DEFAULT_SETTINGS.customMB)
        expect(sanitizeSettings({ customMB: '-5' }).customMB).toBe(DEFAULT_SETTINGS.customMB)
        expect(sanitizeSettings({ customMB: 'abc' }).customMB).toBe(DEFAULT_SETTINGS.customMB)
    })

    it('treats an empty remembered directory as none', () => {
        expect(sanitizeSettings({ outputDir: '' }).outputDir).toBeNull()
        expect(sanitizeSettings({ outputDir: 42 }).outputDir).toBeNull()
    })

    it('only accepts a boolean for the collapsed panel', () => {
        expect(sanitizeSettings({ panelCollapsed: true }).panelCollapsed).toBe(true)
        expect(sanitizeSettings({ panelCollapsed: 'yes' }).panelCollapsed).toBe(false)
    })

    it('only accepts a whole microphone volume from 0 to 300 percent', () => {
        expect(sanitizeSettings({ micVolume: 0 }).micVolume).toBe(0)
        expect(sanitizeSettings({ micVolume: 300 }).micVolume).toBe(300)
        for (const micVolume of [-1, 301, 12.5, '150', null]) {
            expect(sanitizeSettings({ micVolume }).micVolume).toBe(DEFAULT_SETTINGS.micVolume)
        }
    })

    it('only accepts a whole microphone delay up to 2 seconds either way', () => {
        expect(sanitizeSettings({ micDelay: 2000 }).micDelay).toBe(2000)
        expect(sanitizeSettings({ micDelay: -2000 }).micDelay).toBe(-2000)
        for (const micDelay of [2001, -2001, 12.5, '100', null]) {
            expect(sanitizeSettings({ micDelay }).micDelay).toBe(DEFAULT_SETTINGS.micDelay)
        }
    })
})
