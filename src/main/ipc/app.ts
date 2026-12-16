import { ipcMain, app, shell } from 'electron'
import { join } from 'path'
import type { LicenseDoc } from '@shared/types'
import { CH } from '@shared/channels'
import { log, logFilePath } from '../log'

/** the longest error text from the window that goes to the log. It holds a message and a stack trace. */
const MAX_RENDERER_ERROR = 4000

/**
 * electron-builder copies the two documents to resources/licenses/ with its own
 * file names. A development run reads them from the repository root. The window
 * sends only the name of the document, and never a path.
 */
function licensePath(doc: LicenseDoc): string {
    if (doc === 'notices') {
        const name = 'THIRD-PARTY-NOTICES.md'
        return app.isPackaged
            ? join(process.resourcesPath, 'licenses', name)
            : join(app.getAppPath(), name)
    }
    return app.isPackaged
        ? join(process.resourcesPath, 'licenses', 'GPLv3.txt')
        : join(app.getAppPath(), 'LICENSE')
}

/**
 * The version is read synchronously, because the window shows it from the
 * first frame.
 *
 * Errors from the window go to the same log file as all other errors. The crash
 * screen tells the user to open this log, so the log must contain the error.
 */
export function registerAppIpc(): void {
    ipcMain.on(CH.appVersion, (e) => {
        e.returnValue = app.getVersion()
    })

    ipcMain.handle(CH.appOpenLog, async () => {
        await shell.openPath(logFilePath())
    })

    ipcMain.handle(CH.appOpenLicense, async (_e, doc: LicenseDoc) => {
        await shell.openPath(licensePath(doc))
    })

    ipcMain.on(CH.appLogError, (_e, message: unknown) => {
        log.error('renderer', String(message).slice(0, MAX_RENDERER_ERROR))
    })
}
