import { readdir } from 'fs/promises'
import { basename, dirname, extname, join } from 'path'
import type { MicSearch } from '@shared/types'
import { allowRead } from './access'

export const MIC_EXTENSION = 'm4a'

const isM4a = (name: string): boolean => extname(name).slice(1).toLowerCase() === MIC_EXTENSION
const stem = (name: string): string => basename(name, extname(name)).toLowerCase()

/**
 * The m4a files that match the video's name, best match first. A match has
 * the exact name, or the name plus a suffix such as "_mic".
 */
export function micCandidates(videoPath: string, names: string[]): string[] {
    const base = stem(videoPath)
    const rank = (name: string): number => (stem(name) === base ? 0 : 1)
    return names
        .filter((name) => {
            if (!isM4a(name)) return false
            const s = stem(name)
            return s === base || (s.startsWith(base) && /^[ _.\-(]/.test(s.slice(base.length)))
        })
        .sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b))
}

/**
 * Finds the AMD Adrenalin microphone file next to a video and lets the app
 * read it. Files without audio are skipped.
 */
export async function findMicFile(
    videoPath: string,
    hasAudio: (path: string) => Promise<boolean>
): Promise<MicSearch> {
    const dir = dirname(videoPath)
    let names: string[]
    try {
        names = await readdir(dir)
    } catch {
        return { file: null, otherM4a: false }
    }

    for (const name of micCandidates(videoPath, names)) {
        const path = join(dir, name)
        if (await hasAudio(path)) {
            allowRead(path)
            return { file: path, otherM4a: false }
        }
    }
    return { file: null, otherM4a: names.some(isM4a) }
}
