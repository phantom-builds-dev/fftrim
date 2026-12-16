import { statSync } from 'fs'
import { dirname, extname } from 'path'
import { VIDEO_EXTENSIONS } from '@shared/media'
import { allowRead } from './access'

let sourceDir: string | null = null

/**
 * The only place where a source video gets read access. The open dialog and a
 * drop both use it, so the read access and the remembered folder always agree.
 */
export function acceptSource(filePath: string): void {
    allowRead(filePath)
    sourceDir = dirname(filePath)
}

/**
 * The folder of the last source. The next open dialog starts there. It is not
 * kept when the app closes, because the clips of a later session can be in a
 * different folder.
 */
export function lastSourceDir(): string | null {
    return sourceDir
}

function isVideoPath(filePath: string): boolean {
    const ext = extname(filePath).slice(1).toLowerCase()
    return VIDEO_EXTENSIONS.includes(ext)
}

function isFile(filePath: string): boolean {
    try {
        return statSync(filePath).isFile()
    } catch {
        return false
    }
}

/**
 * A dropped path comes from the window, not from a dialog, so it is checked
 * first. It must be an existing file with a file extension that the app can
 * open.
 */
export function acceptDroppedSource(filePath: string): boolean {
    if (!isVideoPath(filePath) || !isFile(filePath)) return false
    acceptSource(filePath)
    return true
}
