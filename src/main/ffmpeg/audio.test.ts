import { describe, it, expect } from 'vitest'
import type { ExportOptions, MediaInfo } from '@shared/types'
import { audioArgs } from './audio'

function info(overrides: Partial<MediaInfo> = {}): MediaInfo {
    return {
        path: 'C:\\clips\\in.mp4',
        durationSec: 60,
        width: 1920,
        height: 1080,
        fps: 60,
        videoCodec: 'h264',
        audioCodec: 'aac',
        hasAudio: true,
        audioTracks: 1,
        sizeBytes: 100 * 1024 * 1024,
        ...overrides
    }
}

function opts(overrides: Partial<ExportOptions> = {}): ExportOptions {
    return {
        input: 'C:\\clips\\in.mp4',
        output: 'C:\\clips\\out.mp4',
        start: 12.5,
        end: 30,
        mode: 'trim',
        ...overrides
    }
}

const AAC = ['-c:a', 'aac', '-b:a', '192k']
const MIC_FILE = 'C:\\clips\\in.m4a'
const ALIGN = 'aresample=async=1:first_pts=0'
const LIMIT = 'alimiter=limit=0.891:level=0:latency=1'
const MIX = `[game][mic]amix=inputs=2:duration=longest:normalize=0,${LIMIT}[mix]`

describe('audioArgs', () => {
    it('writes no audio when muted, or when there is nothing to write', () => {
        expect(audioArgs(opts({ mute: true }), info(), 192)).toEqual({
            inputs: [],
            output: ['-an']
        })
        expect(
            audioArgs(opts({ mute: true, mic: { kind: 'file', path: MIC_FILE } }), info(), 192)
        ).toEqual({ inputs: [], output: ['-an'] })
        expect(audioArgs(opts(), info({ hasAudio: false }), 192).output).toEqual(['-an'])
    })

    it('keeps only the game track when the microphone is off', () => {
        const a = audioArgs(opts(), info({ audioTracks: 2 }), 192)
        expect(a).toEqual({ inputs: [], output: ['-map', '0:V:0', '-map', '0:a:0', ...AAC] })
    })

    it('lines both tracks up with the clip start before mixing a ShadowPlay microphone', () => {
        const a = audioArgs(opts({ mic: { kind: 'track' } }), info({ audioTracks: 2 }), 192)
        expect(a.inputs).toEqual([])
        expect(a.output).toEqual([
            '-filter_complex',
            `[0:a:0]${ALIGN}[game];[0:a:1]${ALIGN}[mic];${MIX}`,
            '-map',
            '0:V:0',
            '-map',
            '[mix]',
            ...AAC
        ])
    })

    it('reads an AMD microphone file from the same point as the video', () => {
        const a = audioArgs(opts({ mic: { kind: 'file', path: MIC_FILE } }), info(), 192)
        expect(a.inputs).toEqual(['-ss', '12.5', '-i', MIC_FILE])
        expect(a.output[1]).toBe(`[0:a:0]${ALIGN}[game];[1:a:0]${ALIGN}[mic];${MIX}`)
    })

    it('uses the microphone file alone when the video has no audio', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE } }),
            info({ hasAudio: false, audioTracks: 0 }),
            192
        )
        expect(a.output).toEqual([
            '-filter_complex',
            `[1:a:0]${ALIGN}[mic]`,
            '-map',
            '0:V:0',
            '-map',
            '[mic]',
            ...AAC
        ])
    })

    it('changes the microphone volume before the mix', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'track' }, micVolume: 250 }),
            info({ audioTracks: 2 }),
            192
        )
        expect(a.output[1]).toBe(`[0:a:0]${ALIGN}[game];[0:a:1]${ALIGN},volume=2.5[mic];${MIX}`)
        expect(
            audioArgs(opts({ mic: { kind: 'track' }, micVolume: 0 }), info(), 192).output[1]
        ).toBe(`[0:a:0]${ALIGN}[game];[0:a:1]${ALIGN},volume=0[mic];${MIX}`)
    })

    it('changes the volume of a microphone file used alone', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, micVolume: 35 }),
            info({ hasAudio: false, audioTracks: 0 }),
            192
        )
        expect(a.output[1]).toBe(`[1:a:0]${ALIGN},volume=0.35[mic]`)
    })

    it('delays a microphone file by reading it from an earlier point', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, micDelay: 1000 }),
            info(),
            192
        )
        expect(a.inputs).toEqual(['-ss', '11.5', '-i', MIC_FILE])
        expect(a.output[1]).toBe(`[0:a:0]${ALIGN}[game];[1:a:0]${ALIGN}[mic];${MIX}`)
    })

    it('plays a microphone earlier by reading it from a later point', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, micDelay: -250 }),
            info(),
            192
        )
        expect(a.inputs).toEqual(['-ss', '12.75', '-i', MIC_FILE])
    })

    it('reads a delayed ShadowPlay track from a second copy of the source', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'track' }, micDelay: 1000 }),
            info({ audioTracks: 2 }),
            192
        )
        expect(a.inputs).toEqual(['-ss', '11.5', '-i', 'C:\\clips\\in.mp4'])
        expect(a.output[1]).toBe(`[0:a:0]${ALIGN}[game];[1:a:1]${ALIGN}[mic];${MIX}`)
    })

    it('adds silence only for the part of a delay before the recording starts', () => {
        const a = audioArgs(
            opts({ start: 0.4, mic: { kind: 'file', path: MIC_FILE }, micDelay: 1000 }),
            info(),
            192
        )
        expect(a.inputs).toEqual(['-ss', '0', '-i', MIC_FILE])
        expect(a.output[1]).toBe(
            `[0:a:0]${ALIGN}[game];[1:a:0]${ALIGN},adelay=delays=600:all=1[mic];${MIX}`
        )
    })

    it('changes the game audio volume of a clip without a microphone', () => {
        const a = audioArgs(opts({ gameVolume: 50 }), info(), 192)
        expect(a.output).toEqual([
            '-filter_complex',
            '[0:a:0]volume=0.5[game]',
            '-map',
            '0:V:0',
            '-map',
            '[game]',
            ...AAC
        ])
    })

    it('limits a single track only when its volume is above 100%', () => {
        expect(audioArgs(opts({ gameVolume: 150 }), info(), 192).output[1]).toBe(
            `[0:a:0]volume=1.5,${LIMIT}[game]`
        )
        expect(audioArgs(opts({ gameVolume: 100 }), info(), 192).output).toEqual([
            '-map',
            '0:V:0',
            '-map',
            '0:a:0',
            ...AAC
        ])
        const micAlone = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, micVolume: 200 }),
            info({ hasAudio: false, audioTracks: 0 }),
            192
        )
        expect(micAlone.output[1]).toBe(`[1:a:0]${ALIGN},volume=2,${LIMIT}[mic]`)
    })

    it('changes the game audio and the microphone separately before the mix', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, gameVolume: 80, micVolume: 150 }),
            info(),
            192
        )
        expect(a.output[1]).toBe(
            `[0:a:0]${ALIGN},volume=0.8[game];[1:a:0]${ALIGN},volume=1.5[mic];${MIX}`
        )
    })

    it('ignores the game audio volume when the video has no audio of its own', () => {
        const a = audioArgs(
            opts({ mic: { kind: 'file', path: MIC_FILE }, gameVolume: 20 }),
            info({ hasAudio: false, audioTracks: 0 }),
            192
        )
        expect(a.output[1]).toBe(`[1:a:0]${ALIGN}[mic]`)
    })

    it('ignores the microphone volume and delay when the microphone is off', () => {
        const a = audioArgs(opts({ micVolume: 200, micDelay: 500 }), info({ audioTracks: 2 }), 192)
        expect(a).toEqual({ inputs: [], output: ['-map', '0:V:0', '-map', '0:a:0', ...AAC] })
    })
})
