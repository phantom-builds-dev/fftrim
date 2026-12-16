import { ipcMain } from 'electron'
import type { MicSource, PlanArgs } from '@shared/types'
import { CH } from '@shared/channels'
import { copyMicTrack, hasAudioStream, probe, resolvePlan } from '../ffmpeg'
import { allowRead, isReadAllowed } from '../media/access'
import { acceptDroppedSource } from '../media/open'
import { findMicFile } from '../media/mic'
import { isDraggingOut } from '../media/dragOut'
import { userMessage } from '../errors'

/** a microphone file is used only when the app is allowed to read it. */
export function isMicAllowed(mic: MicSource | null | undefined): boolean {
    return mic?.kind !== 'file' || isReadAllowed(mic.path)
}

/**
 * A dropped file does not go through the open dialog, so it has no read access
 * yet. The probe and the media protocol refuse it until it is accepted.
 * Planning has the same check, because it reads the source with ffmpeg for the
 * sample encode.
 *
 * A drop of the export that the user is dragging out of the app is ignored, so
 * a slip of the mouse does not replace the open clip with its own export.
 */
export function registerMediaIpc(): void {
    ipcMain.handle(CH.mediaAcceptDrop, (_e, input: string): boolean => {
        if (typeof input === 'string' && isDraggingOut(input)) return false
        if (!acceptDroppedSource(input)) {
            throw new Error('That file is not a video this app can open.')
        }
        return true
    })

    ipcMain.handle(CH.mediaProbe, async (_e, input: string) => {
        if (!isReadAllowed(input)) throw new Error('This file has not been opened by the user.')
        try {
            return await probe(input)
        } catch (err) {
            throw new Error(userMessage(err))
        }
    })

    ipcMain.handle(CH.mediaFindMic, (_e, input: string) => {
        if (!isReadAllowed(input)) throw new Error('This file has not been opened by the user.')
        return findMicFile(input, hasAudioStream)
    })

    ipcMain.handle(CH.mediaMicTrack, async (_e, input: string) => {
        if (!isReadAllowed(input)) throw new Error('This file has not been opened by the user.')
        const copy = await copyMicTrack(input)
        if (copy) allowRead(copy)
        return copy
    })

    ipcMain.handle(CH.mediaPlan, (_e, args: PlanArgs) => {
        if (!isReadAllowed(args.info.path) || !isMicAllowed(args.mic)) {
            throw new Error('This file has not been opened by the user.')
        }
        return resolvePlan(
            args.info,
            args.start,
            args.end,
            args.targetBytes,
            args.codec,
            args.mute,
            args.crop,
            args.mic,
            args.measure !== false
        )
    })
}
