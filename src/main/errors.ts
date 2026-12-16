import { FfmpegError, TimeoutError } from './ffmpeg'

/**
 * ffmpeg errors that get their own message. For other errors, the user gets the
 * exit code and a pointer to the log, because ffmpeg writes thousands of lines
 * of output. The patterns are compared with the end of stderr, because ffmpeg
 * writes the error that stopped it last.
 */
const KNOWN: Array<[RegExp, string]> = [
    [/no space left|enospc/i, 'The disk ran out of space part way through.'],
    [
        /permission denied|eacces|read-only file system/i,
        'The file could not be written there. Try saving somewhere else.'
    ],
    [
        /no such file or directory|enoent/i,
        'A file the export needed went missing while it was running.'
    ],
    [
        /invalid data found|moov atom not found|could not find codec/i,
        'This video could not be read. The file may be damaged or in a format ffmpeg cannot decode.'
    ]
]

function errorCode(err: unknown): string | undefined {
    return err instanceof Error ? (err as NodeJS.ErrnoException).code : undefined
}

/**
 * Changes an error from the main process into one line of text for the window.
 */
export function userMessage(err: unknown): string {
    if (err instanceof TimeoutError) {
        return `${err.bin} stopped responding and was closed.`
    }
    if (err instanceof FfmpegError) {
        const known = KNOWN.find(([pattern]) => pattern.test(err.stderr))
        return (
            known?.[1] ??
            `${err.bin} error ${err.code}. Open the log for the full output and send it on.`
        )
    }
    // The app starts ffmpeg and ffprobe from absolute paths, so this means one is missing.
    if (errorCode(err) === 'ENOENT') {
        return 'The bundled ffmpeg could not be started. The installation may be damaged.'
    }
    return err instanceof Error ? err.message : String(err)
}
