import { app } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '@shared/settings'
import { log } from './log'

const WRITE_DELAY_MS = 400

let current: Settings = DEFAULT_SETTINGS
let writeTimer: NodeJS.Timeout | null = null

function settingsPath(): string {
    return join(app.getPath('userData'), 'settings.json')
}

function write(): void {
    writeTimer = null
    try {
        writeFileSync(settingsPath(), JSON.stringify(current, null, 2), 'utf8')
    } catch (err) {
        log.warn('could not write settings', err)
    }
}

/** Call this when the app is ready. A missing or damaged file gives the defaults. */
export function loadSettings(): void {
    try {
        current = sanitizeSettings(JSON.parse(readFileSync(settingsPath(), 'utf8')))
    } catch {
        current = DEFAULT_SETTINGS
    }
}

export function getSettings(): Settings {
    return current
}

/**
 * The file is written after a short wait, because the window sends a change
 * for each key press in the custom size field.
 */
export function patchSettings(patch: Partial<Settings>): Settings {
    current = sanitizeSettings({ ...current, ...patch }, current)
    if (writeTimer) clearTimeout(writeTimer)
    writeTimer = setTimeout(write, WRITE_DELAY_MS)
    return current
}

/** Writes a waiting change to the file before the app closes. */
export function flushSettings(): void {
    if (!writeTimer) return
    clearTimeout(writeTimer)
    write()
}
