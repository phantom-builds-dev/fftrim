import type { JSX } from 'react'
import {
    ExportIcon as Export,
    ArrowDownIcon as ArrowDown,
    ArrowSquareOutIcon as ArrowSquareOut,
    CheckIcon as Check,
    FileTextIcon as FileText,
    FileVideoIcon as FileVideo
} from '@phosphor-icons/react'
import type { Codec, ExportPlan } from '@shared/types'
import type { ExportStatus, SavedExport } from '../hooks/useExport'
import { formatBytes } from '../lib/format'

interface Props {
    /** the height of the picture after the crop, before any downscale. */
    frameHeight: number
    /** the source frame rate. */
    frameFps: number
    plan: ExportPlan | null
    compressing: boolean
    belowMinimum: boolean
    codec: Codec
    status: ExportStatus | null
    /** the last export, shown in place of the export button. */
    saved: SavedExport | null
    /** checks again that the saved video still exists. */
    onCheckSaved: () => void
    estimating: boolean
    exporting: boolean
    progress: number
    onExport: () => void
    onCancel: () => void
}

/**
 * The size text. A target below the minimum shows a dash, because no export can
 * reach that target. While the plan is calculated, the text shows the unit
 * without a number.
 */
function sizeLabel(belowMinimum: boolean, pending: boolean, bytes: number): string {
    if (belowMinimum) return '—'
    if (pending) return '… MB'
    return `~${formatBytes(bytes)}`
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path

/**
 * The estimate, and the export button. After an export, the saved video takes
 * the place of the export button until an export setting changes (see
 * useExport). Its thumbnail can be dragged from here straight into a chat or a
 * folder. The notes describe the next export, so they are hidden meanwhile.
 */
export default function EstimateRow({
    frameHeight,
    frameFps,
    plan,
    compressing,
    belowMinimum,
    codec,
    status,
    saved,
    onCheckSaved,
    estimating,
    exporting,
    progress,
    onExport,
    onCancel
}: Props): JSX.Element {
    const estimateBytes = plan?.estimatedBytes ?? 0
    const outputHeight = plan?.scaleHeight ?? frameHeight
    const outputFps = Math.round(plan?.outputFps ?? frameFps)
    const estCodec = codec === 'h265' ? 'H.265' : 'H.264'
    const pending = estimating || plan === null

    const pct = Math.round(progress * 100)

    return (
        <div className="ctrl-row estimate-row">
            <div className="est-left">
                <span className="ctrl-label">Estimate</span>
                <div className="est-body">
                    <span className="est-size mono">
                        {sizeLabel(belowMinimum, pending, estimateBytes)}
                    </span>
                    <div className="est-meta">
                        <span className="mono est-dim">
                            {outputHeight}p{outputFps > 0 ? outputFps : ''}
                        </span>
                        <span className="fm-dot">•</span>
                        <span className="est-dim">{estCodec}</span>
                    </div>
                </div>

                <div className="est-sub">
                    {!saved && (
                        <>
                            {plan?.downscaled && (
                                <span className="badge-down">
                                    <ArrowDown size={13} weight="bold" />
                                    reduced to fit target
                                </span>
                            )}
                            {plan?.underTarget && (
                                <span className="est-note">
                                    already under target: cutting at source quality
                                </span>
                            )}
                            {!compressing && (
                                <span className="est-note">
                                    exact cut at source quality: final size may differ
                                </span>
                            )}
                            {estimating && <span className="est-note">measuring the source…</span>}
                        </>
                    )}
                    {status?.kind === 'error' && (
                        <span className="est-error">
                            {status.text}
                            {status.logged && (
                                <button className="link" onClick={() => window.api.openLog()}>
                                    <FileText size={13} weight="bold" />
                                    Open log
                                </button>
                            )}
                        </span>
                    )}
                </div>
            </div>

            <div className="est-right">
                {exporting ? (
                    <div className="exporting">
                        <div className="progress">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="progress-pct mono">{pct}%</span>
                        <button className="btn-ghost" onClick={onCancel}>
                            Cancel
                        </button>
                    </div>
                ) : saved ? (
                    <div className="saved" onPointerEnter={onCheckSaved}>
                        <div
                            className="saved-thumb"
                            draggable
                            title="Drag the video into Discord, a chat or a folder"
                            onDragStart={(e) => {
                                e.preventDefault()
                                window.api.dragExport(saved.output)
                            }}
                        >
                            {saved.thumbnail ? (
                                <img
                                    src={window.api.mediaUrl(saved.thumbnail)}
                                    alt=""
                                    draggable={false}
                                />
                            ) : (
                                <span className="saved-thumb-empty">
                                    <FileVideo size={24} />
                                </span>
                            )}
                        </div>
                        <div className="saved-info">
                            <span className="saved-name mono">{fileName(saved.output)}</span>
                            <span className="saved-status">
                                <span className="saved-done">
                                    <Check size={13} weight="bold" />
                                    Saved
                                </span>
                                <button
                                    className="link"
                                    onClick={() => window.api.showInFolder(saved.output)}
                                >
                                    <ArrowSquareOut size={13} weight="bold" />
                                    Show in folder
                                </button>
                            </span>
                        </div>
                    </div>
                ) : (
                    <button
                        className="cta"
                        onClick={onExport}
                        disabled={belowMinimum}
                        title={belowMinimum ? 'The target is below the minimum' : 'Export (Enter)'}
                    >
                        <Export size={18} weight="bold" />
                        {compressing ? 'Compress & export' : 'Export trim'}
                    </button>
                )}
            </div>
        </div>
    )
}
