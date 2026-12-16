import type { JSX } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { WarningIcon as Warning } from '@phosphor-icons/react'
import type { MediaInfo } from '@shared/types'
import type { VideoBindings } from '../hooks/usePlayback'
import type { Crop } from '../hooks/useCrop'
import { useGain } from '../hooks/useGain'
import { useLinkedAudio } from '../hooks/useLinkedAudio'
import CropOverlay from './CropOverlay'

interface Props {
    src: string
    muted: boolean
    videoProps: VideoBindings
    failed: boolean
    info: MediaInfo
    crop: Crop
    /** the video's own audio, in percent. 100 is the recorded volume. */
    gameVolume: number
    /** the microphone audio, played along with the video. */
    micUrl: string | null
    micOn: boolean
    /** in percent. 100 is the recorded volume. */
    micVolume: number
    /** in milliseconds. A positive delay plays the microphone later. */
    micDelay: number
    onTogglePlay: () => void
    onError: () => void
}

/**
 * The view is the part of the frame on screen, scaled to fit the preview. In
 * crop mode the view is the whole frame, so the crop box has the full picture
 * around it. Out of crop mode the view is the crop, so the preview shows what
 * the export will contain.
 *
 * The video is sized from the width and height ffprobe reports. The crop box
 * then covers exactly the source pixels that ffmpeg cuts.
 */
export default function Preview({
    src,
    muted,
    videoProps,
    failed,
    info,
    crop,
    gameVolume,
    micUrl,
    micOn,
    micVolume,
    micDelay,
    onTogglePlay,
    onError
}: Props): JSX.Element {
    const wrapRef = useRef<HTMLDivElement>(null)
    const micRef = useRef<HTMLAudioElement>(null)
    useGain(videoProps.ref, src, muted ? 0 : gameVolume / 100)
    useGain(micRef, micUrl, micVolume / 100)
    useLinkedAudio(videoProps.ref, micRef, micUrl, micOn, micDelay / 1000)
    const [box, setBox] = useState({ width: 0, height: 0 })

    useLayoutEffect(() => {
        const el = wrapRef.current
        if (!el) return
        const measure = (): void => {
            const r = el.getBoundingClientRect()
            setBox({ width: r.width, height: r.height })
        }

        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const view =
        crop.editing || !crop.crop
            ? { x: 0, y: 0, width: info.width, height: info.height }
            : crop.crop
    const scale =
        view.width > 0 && view.height > 0
            ? Math.min(box.width / view.width, box.height / view.height)
            : 0
    const viewWidth = view.width * scale
    const viewHeight = view.height * scale

    return (
        <div className="preview-wrap" ref={wrapRef}>
            <div
                className="preview-view"
                style={{
                    left: (box.width - viewWidth) / 2,
                    top: (box.height - viewHeight) / 2,
                    width: viewWidth,
                    height: viewHeight
                }}
            >
                <video
                    className="preview"
                    style={{
                        left: -view.x * scale,
                        top: -view.y * scale,
                        width: info.width * scale,
                        height: info.height * scale
                    }}
                    src={src}
                    crossOrigin="anonymous"
                    muted={muted}
                    onClick={onTogglePlay}
                    {...videoProps}
                    onError={onError}
                />
                {micUrl && (
                    <audio ref={micRef} src={micUrl} preload="auto" crossOrigin="anonymous" />
                )}
                {crop.editing && crop.rect && (
                    <CropOverlay
                        info={info}
                        rect={crop.rect}
                        scale={scale}
                        active={crop.active}
                        onChange={crop.setRect}
                        onActivate={crop.setActive}
                        onReset={crop.reset}
                    />
                )}
            </div>
            {failed && (
                <div className="preview-notice">
                    <Warning size={30} weight="thin" />
                    <div className="preview-notice-title">
                        {info.videoCodec.toUpperCase()} cannot be played back here
                    </div>
                    <div className="preview-notice-body">
                        Set the trim points from the timeline. The export reads this file with
                        ffmpeg and is unaffected.
                    </div>
                </div>
            )}
        </div>
    )
}
