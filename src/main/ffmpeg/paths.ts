import ffmpegStatic from 'ffmpeg-static'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'

/**
 * Absolute paths to the bundled ffmpeg and ffprobe. In an installed app they are
 * in app.asar.unpacked, because a program cannot run from inside an archive.
 * See `asarUnpack` in electron-builder.yml.
 */
export const ffmpegPath = (ffmpegStatic as unknown as string).replace(
    'app.asar',
    'app.asar.unpacked'
)
export const ffprobePath = ffprobeInstaller.path.replace('app.asar', 'app.asar.unpacked')

export const nullSink = process.platform === 'win32' ? 'NUL' : '/dev/null'
