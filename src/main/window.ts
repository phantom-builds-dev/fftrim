import { app, BrowserWindow, dialog, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { CH } from '@shared/channels'
import { isExporting } from './ffmpeg'
import icon from '../../resources/icon.png?asset'

let mainWindow: BrowserWindow | null = null

function openExternal(url: string): void {
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url)
}

function isAppUrl(url: string): boolean {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (is.dev && devUrl) return url.startsWith(devUrl)
    try {
        return new URL(url).protocol === 'file:'
    } catch {
        return false
    }
}

export function installNavigationGuards(): void {
    app.on('web-contents-created', (_, contents) => {
        contents.on('will-navigate', (event, url) => {
            if (isAppUrl(url)) return
            event.preventDefault()
            openExternal(url)
        })
        contents.on('will-attach-webview', (event) => event.preventDefault())
    })
}

export function getMainWindow(): BrowserWindow | null {
    return mainWindow
}

/**
 * Shows the export progress on the taskbar button, so it is visible when the
 * window is in the background. A fraction of -1 removes it.
 */
export function setTaskbarProgress(fraction: number): void {
    const win = mainWindow
    if (win && !win.isDestroyed()) win.setProgressBar(fraction)
}

/** Flashes the taskbar button until the window is brought back to the front. */
export function flashForAttention(): void {
    const win = mainWindow
    if (!win || win.isDestroyed() || win.isFocused()) return
    win.flashFrame(true)
    win.once('focus', () => {
        if (!win.isDestroyed()) win.flashFrame(false)
    })
}

/**
 * Closing the window during an export stops the export and deletes the partial
 * file. On a long export that is a lot of work to lose, so the user must
 * confirm. The dialog is synchronous, because a close can be stopped only
 * inside its handler.
 */
function confirmDiscardExport(win: BrowserWindow): boolean {
    const choice = dialog.showMessageBoxSync(win, {
        type: 'warning',
        buttons: ['Keep exporting', 'Discard and close'],
        defaultId: 0,
        cancelId: 0,
        message: 'An export is still running.',
        detail: 'Closing now stops it and deletes the part that has been written.'
    })
    return choice === 1
}

/**
 * Makes the application window. The icon is set here for a development run,
 * which otherwise shows the Electron icon. An installed app gets its icon from
 * the executable.
 */
export function createWindow(): BrowserWindow {
    const win = new BrowserWindow({
        width: 1000,
        height: 760,
        minWidth: 760,
        minHeight: 580,
        show: false,
        frame: false,
        backgroundColor: '#22262F',
        title: 'FFtrim',
        icon,
        autoHideMenuBar: true,
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false
        }
    })
    mainWindow = win

    win.maximize()

    win.on('ready-to-show', () => win.show())
    win.on('close', (event) => {
        if (isExporting() && !confirmDiscardExport(win)) event.preventDefault()
    })
    win.on('closed', () => {
        if (mainWindow === win) mainWindow = null
    })

    const sendMaxState = (): void => {
        if (!win.isDestroyed()) win.webContents.send(CH.windowMaximized, win.isMaximized())
    }
    win.on('maximize', sendMaxState)
    win.on('unmaximize', sendMaxState)

    win.webContents.setWindowOpenHandler((details) => {
        openExternal(details.url)
        return { action: 'deny' }
    })

    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
        win.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
        win.loadFile(join(__dirname, '../renderer/index.html'))
    }

    return win
}
