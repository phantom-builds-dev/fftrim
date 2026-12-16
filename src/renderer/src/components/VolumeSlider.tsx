import type { CSSProperties, JSX } from 'react'
import { MAX_VOLUME, VOLUME_STEP } from '@shared/limits'

interface Props {
    /** what the slider changes, for example "Game audio". */
    name: string
    /** in percent. 100 is the recorded volume. */
    volume: number
    disabled: boolean
    onChange: (volume: number) => void
}

/**
 * a volume slider from 0 to 300 percent. A double-click sets it back to 100
 * percent. A slider is an input, and the shortcuts are off while an input has
 * focus, so a mouse drag gives the focus back when it ends.
 */
export default function VolumeSlider({ name, volume, disabled, onChange }: Props): JSX.Element {
    return (
        <label className={`volume ${disabled ? 'off' : ''}`}>
            <input
                type="range"
                min={0}
                max={MAX_VOLUME}
                step={VOLUME_STEP}
                value={volume}
                disabled={disabled}
                aria-label={`${name} volume`}
                title={`${name} volume. Double-click to set it back to 100%.`}
                style={{ '--fill': `${(volume / MAX_VOLUME) * 100}%` } as CSSProperties}
                onChange={(e) => onChange(Number(e.target.value))}
                onDoubleClick={() => onChange(100)}
                onPointerUp={(e) => e.currentTarget.blur()}
            />
            <span className="volume-value mono">{volume}%</span>
        </label>
    )
}
