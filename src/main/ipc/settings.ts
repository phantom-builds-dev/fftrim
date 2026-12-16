import { ipcMain } from 'electron'
import type { Settings } from '@shared/settings'
import { CH } from '@shared/channels'
import { getSettings, patchSettings } from '../settings'

/**
 * The settings are read synchronously, so the window has them for its first
 * render. Otherwise the window shows the defaults for a moment and then changes.
 */
export function registerSettingsIpc(): void {
    ipcMain.on(CH.settingsGet, (e) => {
        e.returnValue = getSettings()
    })

    ipcMain.on(CH.settingsPatch, (_e, patch: Partial<Settings>) => {
        patchSettings(patch)
    })
}
