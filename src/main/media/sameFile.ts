import { resolve } from 'path'

/**
 * True when two paths name the same file. Windows file names are not case
 * sensitive, so `clip.MP4` and `clip.mp4` are the same file there.
 */
export function sameFile(a: string, b: string, platform = process.platform): boolean {
    const ra = resolve(a)
    const rb = resolve(b)
    return platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb
}
