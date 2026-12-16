import type { JSX } from 'react'
import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { CropRect, MediaInfo } from '@shared/types'
import { adjustCrop, isFullFrame, type CropHandle } from '../lib/crop'

interface Props {
    info: MediaInfo
    rect: CropRect
    /** screen pixels per source pixel. */
    scale: number
    active: CropHandle
    onChange: (rect: CropRect) => void
    onActivate: (handle: CropHandle) => void
    onReset: () => void
}

const HANDLES: CropHandle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']

const pct = (n: number, of: number): string => `${(n / of) * 100}%`

/**
 * The crop box over the whole frame. The area outside the box is dimmed. The
 * dimmed area lets clicks through to the video, so a click there still plays
 * and pauses.
 */
export default function CropOverlay({
    info,
    rect,
    scale,
    active,
    onChange,
    onActivate,
    onReset
}: Props): JSX.Element {
    const dragAbortRef = useRef<AbortController | null>(null)

    useEffect(() => () => dragAbortRef.current?.abort(), [])

    const beginDrag = (handle: CropHandle, e: ReactPointerEvent): void => {
        if (e.button !== 0 || scale <= 0) return
        e.preventDefault()
        e.stopPropagation()
        onActivate(handle)

        const from = rect
        const x0 = e.clientX
        const y0 = e.clientY
        dragAbortRef.current?.abort()
        const drag = new AbortController()
        dragAbortRef.current = drag
        window.addEventListener(
            'pointermove',
            (m) => {
                const dx = (m.clientX - x0) / scale
                const dy = (m.clientY - y0) / scale
                onChange(adjustCrop(from, handle, dx, dy, info))
            },
            { signal: drag.signal }
        )
        window.addEventListener('pointerup', () => drag.abort(), { signal: drag.signal })
    }

    return (
        <div className="crop-layer">
            <div
                className="crop-box"
                style={{
                    left: pct(rect.x, info.width),
                    top: pct(rect.y, info.height),
                    width: pct(rect.width, info.width),
                    height: pct(rect.height, info.height)
                }}
                onPointerDown={(e) => beginDrag('move', e)}
            >
                {HANDLES.map((h) => (
                    <div
                        key={h}
                        className={`crop-handle crop-${h}${active === h ? ' active' : ''}`}
                        onPointerDown={(e) => beginDrag(h, e)}
                    />
                ))}
            </div>

            <div className="crop-readout">
                <span className="mono">
                    {rect.width} × {rect.height}
                    <span className="crop-at">
                        {' '}
                        at {rect.x}, {rect.y}
                    </span>
                </span>
                {!isFullFrame(rect, info) && (
                    <button className="link" onClick={onReset}>
                        Reset
                    </button>
                )}
            </div>
        </div>
    )
}
