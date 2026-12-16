import { readdir, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { log } from '../log'

/**
 * The names of the temporary files that FFtrim writes: microphone copies
 * (micTrack.ts), sample encodes (sample.ts), export thumbnails (thumbnail.ts)
 * and two-pass stats files (encode.ts). Each name has 12 random hex characters
 * after the prefix.
 */
const TEMP_NAME = /^fftrim-(?:mic-|sample-|thumb-)?[0-9a-f]{12}(?:[.-]|$)/

export function isTempFileName(name: string): boolean {
    return TEMP_NAME.test(name)
}

/**
 * Deletes temporary files that an earlier run did not delete, for example
 * because the app crashed. Call it only after the single instance lock is
 * held, so no other FFtrim is using the files.
 */
export async function removeStaleTempFiles(): Promise<void> {
    const dir = tmpdir()
    let names: string[]
    try {
        names = await readdir(dir)
    } catch (err) {
        log.warn('could not read the temporary folder', dir, err)
        return
    }

    const stale = names.filter(isTempFileName)
    await Promise.all(
        stale.map((name) =>
            rm(join(dir, name), { force: true }).catch((err) =>
                log.warn('could not remove a temporary file', name, err)
            )
        )
    )
    if (stale.length > 0) log.info(`removed ${stale.length} temporary files from an earlier run`)
}
