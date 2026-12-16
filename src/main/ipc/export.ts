import { ipcMain, nativeImage } from 'electron'
import { existsSync } from 'fs'
import { resolve } from 'path'
import type { ExportArgs, ExportOptions, ExportResult, MediaInfo } from '@shared/types'
import icon from '../../../resources/icon.png?asset'
import { CH } from '@shared/channels'
import {
    runExport,
    cancel,
    CancelledError,
    isExporting,
    makeThumbnail,
    THUMB_SCALE
} from '../ffmpeg'
import { allowRead, isReadAllowed, isWriteAllowed } from '../media/access'
import { dragOut } from '../media/dragOut'
import { setTaskbarProgress, flashForAttention } from '../window'
import { userMessage } from '../errors'
import { isMicAllowed } from './media'
import { log } from '../log'

const PROGRESS_MIN_DELTA = 0.005
const PROGRESS_MIN_MS = 80

/** the size of the app icon under the cursor during a drag, in pixels. */
const DRAG_ICON_SIZE = 48

/** the files this session exported. Only these can be dragged out of the app. */
const exported = new Set<string>()

let appDragIcon: Electron.NativeImage | null = null

/** the thumbnail of the last export, shown under the cursor when it is dragged. */
let lastThumb: { file: string; image: Electron.NativeImage } | null = null

/** the width divided by the height of the exported picture. */
function exportAspect(opts: ExportOptions, info: MediaInfo): number {
    return opts.crop ? opts.crop.width / opts.crop.height : info.width / info.height
}

function dragIconFor(file: string): Electron.NativeImage {
    if (lastThumb?.file === file) return lastThumb.image
    appDragIcon ??= nativeImage.createFromPath(icon).resize({ width: DRAG_ICON_SIZE })
    return appDragIcon
}

export function registerExportIpc(): void {
    ipcMain.handle(CH.exportRun, async (e, args: ExportArgs): Promise<ExportResult> => {
        if (isExporting()) {
            return { ok: false, error: 'An export is already in progress.', cancelled: false }
        }
        if (
            !isReadAllowed(args.opts.input) ||
            !isMicAllowed(args.opts.mic) ||
            !isWriteAllowed(args.opts.output)
        ) {
            return {
                ok: false,
                error: 'This file has not been chosen by the user.',
                cancelled: false
            }
        }

        let lastSent = -1
        let lastAt = 0
        const send = (fraction: number): void => {
            const now = Date.now()
            const isEdge = fraction === 1 || lastSent < 0
            if (
                !isEdge &&
                fraction - lastSent < PROGRESS_MIN_DELTA &&
                now - lastAt < PROGRESS_MIN_MS
            ) {
                return
            }
            lastSent = fraction
            lastAt = now
            setTaskbarProgress(fraction)
            if (!e.sender.isDestroyed()) e.sender.send(CH.exportProgress, fraction)
        }

        try {
            await runExport(args.opts, args.info, send)
            const file = resolve(args.opts.output)
            allowRead(file)
            exported.add(file)

            lastThumb = null
            const thumbnail = await makeThumbnail(
                file,
                exportAspect(args.opts, args.info),
                args.opts.end - args.opts.start
            )
            if (thumbnail) {
                allowRead(thumbnail)
                const image = nativeImage.createFromPath(thumbnail)
                if (!image.isEmpty()) {
                    const { width } = image.getSize()
                    lastThumb = { file, image: image.resize({ width: width / THUMB_SCALE }) }
                }
            }

            flashForAttention()
            return { ok: true, output: args.opts.output, thumbnail }
        } catch (err) {
            const cancelled = err instanceof CancelledError
            if (!cancelled) {
                log.error('export failed', err)
                flashForAttention()
            }
            return { ok: false, error: userMessage(err), cancelled }
        } finally {
            setTaskbarProgress(-1)
        }
    })

    ipcMain.handle(CH.exportCancel, () => {
        cancel()
    })

    ipcMain.handle(CH.exportExists, (_e, filePath: string): boolean => {
        if (typeof filePath !== 'string') return false
        const file = resolve(filePath)
        return exported.has(file) && existsSync(file)
    })

    ipcMain.on(CH.exportDrag, (e, filePath: string) => {
        if (typeof filePath !== 'string') return
        const file = resolve(filePath)
        if (!exported.has(file) || !existsSync(file)) return
        dragOut(file, () => e.sender.startDrag({ file, icon: dragIconFor(file) }))
    })
}
