import { ipcMain, dialog, shell, BrowserWindow } from 'electron'
import { existsSync } from 'fs'
import { join, basename, dirname, extname } from 'path'
import type { SaveArgs } from '@shared/types'
import { CH } from '@shared/channels'
import { VIDEO_EXTENSIONS } from '@shared/media'
import { getMainWindow } from '../window'
import { allowRead, allowWrite, isReadAllowed } from '../media/access'
import { acceptSource, lastSourceDir } from '../media/open'
import { MIC_EXTENSION } from '../media/mic'
import { sameFile } from '../media/sameFile'
import { hasAudioStream } from '../ffmpeg'
import { getSettings, patchSettings } from '../settings'

/**
 * The save dialog opens in the last export folder. If there is no such folder,
 * or it no longer exists, the dialog opens in the folder of the source.
 */
function outputDirFor(input: string): string {
    const remembered = getSettings().outputDir
    return remembered && existsSync(remembered) ? remembered : dirname(input)
}

/**
 * The open dialog starts in the folder of the last source, because the next
 * clip is usually in the same folder. If that folder no longer exists, Windows
 * chooses the folder.
 */
function lastInputDir(): string | undefined {
    const remembered = lastSourceDir()
    return remembered && existsSync(remembered) ? remembered : undefined
}

/** Both export modes encode the video again, so the output is always an mp4. */
function suggestOutputPath(input: string, mode: 'trim' | 'compress'): string {
    const base = basename(input, extname(input))
    const suffix = mode === 'trim' ? 'trimmed' : 'compressed'
    return join(outputDirFor(input), `${base}_${suffix}.mp4`)
}

function showOpen(
    win: BrowserWindow | null,
    options: Electron.OpenDialogOptions
): Promise<Electron.OpenDialogReturnValue> {
    return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

function showSave(
    win: BrowserWindow | null,
    options: Electron.SaveDialogOptions
): Promise<Electron.SaveDialogReturnValue> {
    return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)
}

function showError(win: BrowserWindow | null, message: string, detail: string): Promise<unknown> {
    const options: Electron.MessageBoxOptions = { type: 'error', message, detail }
    return win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options)
}

export function registerDialogIpc(): void {
    ipcMain.handle(CH.dialogOpen, async () => {
        const res = await showOpen(getMainWindow(), {
            defaultPath: lastInputDir(),
            properties: ['openFile'],
            filters: [
                { name: 'Video', extensions: VIDEO_EXTENSIONS },
                { name: 'All Files', extensions: ['*'] }
            ]
        })

        if (res.canceled || res.filePaths.length === 0) return null
        acceptSource(res.filePaths[0])
        return res.filePaths[0]
    })

    /**
     * Lets the user pick an AMD Adrenalin microphone file that was not found
     * automatically. Files without audio are rejected.
     */
    ipcMain.handle(CH.dialogOpenMic, async (_e, videoPath: string) => {
        if (!isReadAllowed(videoPath)) throw new Error('This file has not been opened by the user.')
        const res = await showOpen(getMainWindow(), {
            title: 'Choose the microphone file',
            defaultPath: dirname(videoPath),
            properties: ['openFile'],
            filters: [{ name: 'AMD microphone audio', extensions: [MIC_EXTENSION] }]
        })

        if (res.canceled || res.filePaths.length === 0) return null
        const path = res.filePaths[0]
        if (!(await hasAudioStream(path))) {
            throw new Error('That file has no audio FFtrim can read.')
        }
        allowRead(path)
        return path
    })

    ipcMain.handle(CH.dialogSave, async (_e, args: SaveArgs) => {
        const defaultPath = suggestOutputPath(args.input, args.mode)
        const res = await showSave(getMainWindow(), {
            defaultPath,
            filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
        })
        if (res.canceled || !res.filePath) return null
        if (sameFile(res.filePath, args.input)) {
            await showError(
                getMainWindow(),
                'Choose a different file',
                'The output cannot overwrite the source video.'
            )
            return null
        }
        allowWrite(res.filePath)
        patchSettings({ outputDir: dirname(res.filePath) })
        return res.filePath
    })

    ipcMain.handle(CH.shellShowItem, (_e, filePath: string) => {
        shell.showItemInFolder(filePath)
    })
}
