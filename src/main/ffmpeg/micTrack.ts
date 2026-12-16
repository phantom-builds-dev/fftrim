import { rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { randomBytes } from 'crypto'
import { log } from '../log'
import { ffmpegPath } from './paths'
import { run } from './process'

/** the copy reads the whole clip, so a large clip on a slow disk takes a long time. */
const COPY_TIMEOUT_MS = 5 * 60_000

let current: { source: string; out: string; task: Promise<string | null> } | null = null

function remove(path: string): void {
    try {
        rmSync(path, { force: true })
    } catch (err) {
        log.warn('could not remove the microphone copy', path, err)
    }
}

/**
 * Copies the microphone track of a ShadowPlay clip to a temporary m4a, so the
 * preview can play it. Only the copy for the current clip is kept. A failed
 * copy is not kept, so the next request for the clip tries again.
 */
export function copyMicTrack(source: string): Promise<string | null> {
    if (current?.source === source) return current.task
    discardMicTrack()

    const out = join(tmpdir(), `fftrim-mic-${randomBytes(6).toString('hex')}.m4a`)
    // prettier-ignore
    const task = run(
        ffmpegPath,
        ['-v', 'error', '-y', '-i', source, '-map', '0:a:1', '-c', 'copy', out],
        { timeoutMs: COPY_TIMEOUT_MS }
    )
        .then(() => {
            if (current?.out === out) return out
            remove(out)
            return null
        })
        .catch((err) => {
            log.warn('could not copy the microphone track', err)
            remove(out)
            if (current?.out === out) current = null
            return null
        })
    current = { source, out, task }
    return task
}

export function discardMicTrack(): void {
    if (!current) return
    remove(current.out)
    current = null
}
