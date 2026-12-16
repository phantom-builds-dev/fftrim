import type { JSX } from 'react'
import VolumeSlider from './VolumeSlider'

interface Props {
    /** true when the clip has a microphone, so its own audio is the game audio. */
    hasMic: boolean
    muted: boolean
    /** in percent. 100 is the recorded volume. */
    volume: number
    onChangeVolume: (volume: number) => void
}

/**
 * The volume row for the video's own audio. With a microphone row below it,
 * it is called "Game audio" so the two sliders cannot be confused.
 */
export default function GameAudioControls({
    hasMic,
    muted,
    volume,
    onChangeVolume
}: Props): JSX.Element {
    const name = hasMic ? 'Game audio' : 'Audio'
    return (
        <div className="ctrl-row">
            <span className="ctrl-label">{name}</span>
            <div className="ctrl-body">
                <VolumeSlider
                    name={name}
                    volume={volume}
                    disabled={muted}
                    onChange={onChangeVolume}
                />
            </div>
        </div>
    )
}
