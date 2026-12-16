import type { JSX } from 'react'
import { useCallback } from 'react'
import Titlebar from './components/Titlebar'
import Topbar from './components/Topbar'
import DropZone from './components/DropZone'
import Preview from './components/Preview'
import Transport from './components/Transport'
import TrimControls from './components/TrimControls'
import TargetControls from './components/TargetControls'
import EncodeControls from './components/EncodeControls'
import GameAudioControls from './components/GameAudioControls'
import MicControls from './components/MicControls'
import EstimateRow from './components/EstimateRow'
import ControlsPanel from './components/ControlsPanel'
import { useMediaFile } from './hooks/useMediaFile'
import { useTrim } from './hooks/useTrim'
import { useCrop } from './hooks/useCrop'
import { useMic } from './hooks/useMic'
import { useClipState } from './hooks/useClipState'
import { usePlayback } from './hooks/usePlayback'
import { useTargetSize } from './hooks/useTargetSize'
import { useSettings } from './hooks/useSettings'
import { useShortcuts } from './hooks/useShortcuts'
import { useExport, type ExportStatus } from './hooks/useExport'

/**
 * The controls panel stays open during an export, because it shows the
 * progress. The saved setting applies again when the export ends.
 */
export default function App(): JSX.Element {
    const { settings, patch } = useSettings()
    const { info, mediaUrl, error: loadError, previewFailed, onPreviewError, open } = useMediaFile()
    const { start, end, trimDuration, setStart, setEnd } = useTrim(info)
    const { currentTime, playing, seek, skip, stepFrame, togglePlay, videoProps } = usePlayback(
        mediaUrl,
        start,
        end,
        info?.fps ?? 0
    )
    const [mute, setMute] = useClipState(info, false)
    const [gameVolume, setGameVolume] = useClipState(info, 100)

    const mic = useMic(info)
    const hasOutputAudio = (Boolean(info?.hasAudio) || mic.mic?.kind === 'file') && !mute

    const crop = useCrop(info)
    const canCrop = !previewFailed
    const { toggleEditing: toggleCrop } = crop
    const onToggleCrop = useCallback(() => {
        if (canCrop) toggleCrop()
    }, [canCrop, toggleCrop])

    const { targetBytes, compressing, minBytes, belowMinimum } = useTargetSize(
        settings.targetMode,
        settings.customMB,
        trimDuration,
        hasOutputAudio
    )

    const {
        plan,
        estimating,
        exporting,
        progress,
        status: exportStatus,
        saved,
        checkSaved,
        run,
        cancel
    } = useExport({
        info,
        start,
        end,
        targetBytes,
        compressing,
        belowMinimum,
        codec: settings.codec,
        mute,
        crop: crop.crop,
        cropping: crop.editing,
        mic: mic.mic,
        gameVolume,
        micVolume: settings.micVolume,
        micDelay: settings.micDelay
    })

    const setTarget = useCallback(
        (mb: number) => patch({ targetMode: 'custom', customMB: String(mb) }),
        [patch]
    )

    const collapsed = settings.panelCollapsed && !exporting
    const toggleCollapsed = useCallback(() => {
        if (!exporting) patch({ panelCollapsed: !settings.panelCollapsed })
    }, [exporting, patch, settings.panelCollapsed])

    useShortcuts(Boolean(info), {
        cropping: crop.editing,
        onTogglePlay: togglePlay,
        onSkip: skip,
        onStepFrame: stepFrame,
        onSetStart: useCallback(() => setStart(currentTime), [setStart, currentTime]),
        onSetEnd: useCallback(() => setEnd(currentTime), [setEnd, currentTime]),
        onExport: run,
        onToggleControls: toggleCollapsed,
        onToggleCrop,
        onNudgeCrop: crop.nudge
    })

    const status: ExportStatus | null =
        exportStatus ?? (loadError ? { kind: 'error', text: loadError, logged: true } : null)

    return (
        <div className="app">
            <Titlebar />
            {info && <Topbar info={info} onOpen={open} />}

            <main className="stage">
                {mediaUrl && info ? (
                    <Preview
                        src={mediaUrl}
                        muted={mute}
                        videoProps={videoProps}
                        failed={previewFailed}
                        info={info}
                        crop={crop}
                        gameVolume={gameVolume}
                        micUrl={mic.previewUrl}
                        micOn={mic.mic !== null && !mute}
                        micVolume={settings.micVolume}
                        micDelay={settings.micDelay}
                        onTogglePlay={togglePlay}
                        onError={onPreviewError}
                    />
                ) : (
                    <DropZone onOpen={open} error={loadError} />
                )}
            </main>

            {info && (
                <>
                    <Transport
                        duration={info.durationSec}
                        start={start}
                        end={end}
                        currentTime={currentTime}
                        playing={playing}
                        collapsed={collapsed}
                        canCollapse={!exporting}
                        cropping={crop.editing}
                        cropped={crop.crop !== null}
                        canCrop={canCrop}
                        onChangeStart={setStart}
                        onChangeEnd={setEnd}
                        onSeek={seek}
                        onSkip={skip}
                        onTogglePlay={togglePlay}
                        onToggleCollapsed={toggleCollapsed}
                        onToggleCrop={onToggleCrop}
                    />

                    <ControlsPanel collapsed={collapsed}>
                        <TrimControls
                            start={start}
                            end={end}
                            currentTime={currentTime}
                            trimDuration={trimDuration}
                            onChangeStart={setStart}
                            onChangeEnd={setEnd}
                        />

                        <TargetControls
                            mode={settings.targetMode}
                            onChangeMode={(targetMode) => patch({ targetMode })}
                            customMB={settings.customMB}
                            onChangeCustomMB={(customMB) => patch({ customMB })}
                            belowMinimum={belowMinimum}
                            minBytes={minBytes}
                            onSetTarget={setTarget}
                        />

                        <EncodeControls
                            codec={settings.codec}
                            onChangeCodec={(codec) => patch({ codec })}
                            mute={mute}
                            onChangeMute={setMute}
                        />

                        {info.hasAudio && (
                            <GameAudioControls
                                hasMic={mic.source !== null}
                                muted={mute}
                                volume={gameVolume}
                                onChangeVolume={setGameVolume}
                            />
                        )}

                        <MicControls
                            mic={mic}
                            muted={mute}
                            volume={settings.micVolume}
                            onChangeVolume={(micVolume) => patch({ micVolume })}
                            delay={settings.micDelay}
                            onChangeDelay={(micDelay) => patch({ micDelay })}
                        />

                        <div className="divider" />

                        <EstimateRow
                            frameHeight={crop.crop?.height ?? info.height}
                            frameFps={info.fps}
                            plan={plan}
                            compressing={compressing}
                            belowMinimum={belowMinimum}
                            codec={settings.codec}
                            status={status}
                            saved={saved}
                            onCheckSaved={checkSaved}
                            estimating={estimating}
                            exporting={exporting}
                            progress={progress}
                            onExport={run}
                            onCancel={cancel}
                        />
                    </ControlsPanel>
                </>
            )}
        </div>
    )
}
