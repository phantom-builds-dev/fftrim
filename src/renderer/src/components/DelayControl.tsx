import type { JSX, KeyboardEvent, MouseEvent } from 'react'
import { useState } from 'react'
import { MinusIcon as Minus, PlusIcon as Plus } from '@phosphor-icons/react'
import { MAX_MIC_DELAY_MS, MIC_DELAY_STEP_MS } from '@shared/limits'

interface Props {
    /** in milliseconds. A positive delay plays the microphone later. */
    delay: number
    disabled: boolean
    onChange: (delay: number) => void
}

/** the step with Shift held, in milliseconds. */
const BIG_STEP_MS = 100

const clamp = (ms: number): number =>
    Math.max(-MAX_MIC_DELAY_MS, Math.min(MAX_MIC_DELAY_MS, Math.round(ms)))

/**
 * The microphone delay. The buttons and the arrow keys move it by 10 ms, or by
 * 100 ms with Shift. A typed value is used when the field loses focus or Enter
 * is pressed. The preview follows every change, so the delay can be set while
 * the clip plays.
 */
export default function DelayControl({ delay, disabled, onChange }: Props): JSX.Element {
    const [typed, setTyped] = useState<string | null>(null)

    const step = (direction: 1 | -1, big: boolean): void =>
        onChange(clamp(delay + direction * (big ? BIG_STEP_MS : MIC_DELAY_STEP_MS)))

    const commit = (): void => {
        if (typed !== null) {
            const ms = Number.parseInt(typed, 10)
            if (Number.isFinite(ms)) onChange(clamp(ms))
        }
        setTyped(null)
    }

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
        if (e.key === 'Enter') commit()
        else if (e.key === 'Escape') setTyped(null)
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            setTyped(null)
            step(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey)
        }
    }

    const onStep = (direction: 1 | -1) => (e: MouseEvent<HTMLButtonElement>) =>
        step(direction, e.shiftKey)

    return (
        <div
            className={`mic-delay ${disabled ? 'off' : ''}`}
            title="A positive delay plays the microphone later, a negative one earlier."
        >
            <span className="mic-delay-label">Delay</span>
            <button
                className="mic-delay-step"
                disabled={disabled}
                aria-label="Play the microphone earlier"
                title="A negative delay plays the microphone earlier. Use it when you hear your voice after the picture. Hold Shift to step 100 ms."
                onClick={onStep(-1)}
            >
                <Minus size={11} weight="bold" />
            </button>
            <input
                className="mic-delay-value mono"
                inputMode="numeric"
                disabled={disabled}
                aria-label="Microphone delay in milliseconds"
                value={typed ?? String(delay)}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={commit}
                onKeyDown={onKeyDown}
            />
            <span className="mic-delay-unit">ms</span>
            <button
                className="mic-delay-step"
                disabled={disabled}
                aria-label="Play the microphone later"
                title="A positive delay plays the microphone later. Use it when you hear your voice before the picture. Hold Shift to step 100 ms."
                onClick={onStep(1)}
            >
                <Plus size={11} weight="bold" />
            </button>
        </div>
    )
}
