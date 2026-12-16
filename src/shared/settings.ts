import type { Codec, TargetMode } from './types'
import { validMicDelay, validVolume } from './limits'

/**
 * The settings that the app keeps after a restart. Choices for one clip, such
 * as the trim points and mute, are not kept. The folder of the last source is
 * not kept either. The microphone volume and delay are kept, because they
 * depend on the microphone and the recorder, not on the clip.
 */
export interface Settings {
    targetMode: TargetMode
    customMB: string
    codec: Codec
    outputDir: string | null
    panelCollapsed: boolean
    /** in percent. 100 is the recorded volume. */
    micVolume: number
    /** in milliseconds. A positive delay plays the microphone later. */
    micDelay: number
}

export const DEFAULT_SETTINGS: Settings = {
    targetMode: '20',
    customMB: '10',
    codec: 'h264',
    outputDir: null,
    panelCollapsed: false,
    micVolume: 100,
    micDelay: 0
}

const TARGET_MODES: TargetMode[] = ['none', '20', '50', '100', '500', 'custom']
const CODECS: Codec[] = ['h264', 'h265']

/** the custom size is in whole megabytes, with no more digits than the field can show. */
export const MAX_CUSTOM_MB_DIGITS = 4
export const MAX_CUSTOM_MB = 10 ** MAX_CUSTOM_MB_DIGITS - 1

function validCustomMB(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length <= MAX_CUSTOM_MB_DIGITS &&
        /^\d+$/.test(value) &&
        Number(value) > 0
    )
}

/**
 * The settings file can be edited by the user or written by an older version
 * of the app, so each field is checked. An invalid field gets its fallback
 * value.
 */
export function sanitizeSettings(raw: unknown, fallback: Settings = DEFAULT_SETTINGS): Settings {
    const v = (raw ?? {}) as Partial<Record<keyof Settings, unknown>>

    // Version 1.0 had a 10 MB preset. It becomes a custom size of 10 MB, so the
    // target of an existing user does not change.
    if (v.targetMode === '10')
        return sanitizeSettings({ ...v, targetMode: 'custom', customMB: '10' }, fallback)

    return {
        targetMode: TARGET_MODES.includes(v.targetMode as TargetMode)
            ? (v.targetMode as TargetMode)
            : fallback.targetMode,
        customMB: validCustomMB(v.customMB) ? v.customMB : fallback.customMB,
        codec: CODECS.includes(v.codec as Codec) ? (v.codec as Codec) : fallback.codec,
        outputDir: typeof v.outputDir === 'string' && v.outputDir ? v.outputDir : null,
        panelCollapsed:
            typeof v.panelCollapsed === 'boolean' ? v.panelCollapsed : fallback.panelCollapsed,
        micVolume: validVolume(v.micVolume) ? v.micVolume : fallback.micVolume,
        micDelay: validMicDelay(v.micDelay) ? v.micDelay : fallback.micDelay
    }
}
