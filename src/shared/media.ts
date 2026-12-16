export const MEDIA_SCHEME = 'media'

/** The file extensions that the open dialog shows and that a dropped file can have. */
export const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'wmv', 'flv']

export function mediaUrlFor(filePath: string): string {
    return `${MEDIA_SCHEME}://f/${encodeURIComponent(filePath)}`
}
