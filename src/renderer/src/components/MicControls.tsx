import { useState, type JSX } from 'react'
import { CheckIcon as Check, InfoIcon as Info, WarningIcon as Warning } from '@phosphor-icons/react'
import type { Mic } from '../hooks/useMic'
import DelayControl from './DelayControl'
import VolumeSlider from './VolumeSlider'

interface Props {
    mic: Mic
    muted: boolean
    /** in percent. 100 is the recorded volume. */
    volume: number
    onChangeVolume: (volume: number) => void
    /** in milliseconds. A positive delay plays the microphone later. */
    delay: number
    onChangeDelay: (delay: number) => void
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path

/**
 * The microphone row. It only appears for ShadowPlay and AMD Adrenalin clips.
 * The volume slider comes first, so it lines up with the game audio slider.
 */
export default function MicControls({
    mic,
    muted,
    volume,
    onChangeVolume,
    delay,
    onChangeDelay
}: Props): JSX.Element | null {
    const [showInfo, setShowInfo] = useState(false)
    const { source, canChoose, enabled, error } = mic
    if (!source && !canChoose) return null
    const active = enabled && !muted

    return (
        <div className="ctrl-row">
            <span className="ctrl-label">Microphone</span>
            <div className="ctrl-body mic-body">
                {source && (
                    <VolumeSlider
                        name="Microphone"
                        volume={volume}
                        disabled={!active}
                        onChange={onChangeVolume}
                    />
                )}

                {source && (
                    <button
                        className={`mute-check mic-check ${active ? 'on' : ''}`}
                        onClick={() => mic.setEnabled(!enabled)}
                        disabled={muted}
                        title={
                            muted
                                ? 'Mute audio is on, so the export has no audio'
                                : 'Mixed into the preview and the export'
                        }
                    >
                        <span className="mute-box">
                            <Check size={12} weight="bold" />
                        </span>
                        Include microphone
                    </button>
                )}

                {source && (
                    <DelayControl delay={delay} disabled={!active} onChange={onChangeDelay} />
                )}

                <span className="mic-source mono">
                    {source?.kind === 'track' && 'Audio track 2 (ShadowPlay)'}
                    {source?.kind === 'file' && fileName(source.path)}
                    {!source && 'No microphone file matches this video'}
                </span>

                {source?.kind === 'track' && (
                    <div
                        className="info-wrap"
                        onMouseEnter={() => setShowInfo(true)}
                        onMouseLeave={() => setShowInfo(false)}
                    >
                        <Info size={16} className="info-icon" />
                        {showInfo && (
                            <div className="info-pop">
                                <div className="info-title">Microphone track</div>
                                <div className="info-text">
                                    ShadowPlay records the microphone as the second audio track, so
                                    FFtrim uses audio track 2 as the microphone.
                                    <br />
                                    <br />
                                    If this video is not from ShadowPlay, the microphone track is
                                    just audio track 2 of the video. It may not be your microphone.
                                    Turn off <b>Include microphone</b> to keep only track 1.
                                </div>
                                <div className="info-arrow" />
                            </div>
                        )}
                    </div>
                )}

                {canChoose && (
                    <button className="link" onClick={() => void mic.choose()}>
                        {source ? 'Choose another file' : 'Choose file'}
                    </button>
                )}

                {error && (
                    <span className="mic-error">
                        <Warning size={13} weight="bold" />
                        {error}
                    </span>
                )}
            </div>
        </div>
    )
}
