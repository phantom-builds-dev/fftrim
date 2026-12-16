import type {
    MediaInfo,
    ExportOptions,
    ExportPlan,
    ExportResult,
    LicenseDoc,
    MicSearch,
    PlanArgs
} from './types'
import type { Settings } from './settings'

export interface Api {
    appVersion: () => string
    openLog: () => Promise<void>
    openLicense: (doc: LicenseDoc) => Promise<void>
    logError: (message: string) => void
    getSettings: () => Settings
    saveSettings: (patch: Partial<Settings>) => void
    openFile: () => Promise<string | null>
    /** false when the drop is ignored, because it is the export being dragged out. */
    acceptDrop: (input: string) => Promise<boolean>
    probe: (input: string) => Promise<MediaInfo>
    plan: (args: PlanArgs) => Promise<ExportPlan>
    findMicFile: (videoPath: string) => Promise<MicSearch>
    chooseMicFile: (videoPath: string) => Promise<string | null>
    /** copies a ShadowPlay microphone track to a temporary file for the preview. */
    copyMicTrack: (videoPath: string) => Promise<string | null>
    chooseSavePath: (input: string, mode: 'trim' | 'compress') => Promise<string | null>
    runExport: (opts: ExportOptions, info: MediaInfo) => Promise<ExportResult>
    cancelExport: () => Promise<void>
    /**
     * starts a file drag of an exported video, so it can be dropped into a chat
     * or a folder. Call it from a dragstart handler that prevents the default.
     */
    dragExport: (filePath: string) => void
    /** true when a video this session exported is still where it was saved. */
    exportExists: (filePath: string) => Promise<boolean>
    showInFolder: (filePath: string) => Promise<void>
    onProgress: (cb: (fraction: number) => void) => () => void
    mediaUrl: (filePath: string) => string
    minimize: () => Promise<void>
    toggleMaximize: () => Promise<void>
    closeWindow: () => Promise<void>
    isMaximized: () => Promise<boolean>
    onMaximizeChange: (cb: (maximized: boolean) => void) => () => void
    pathForFile: (file: File) => string
}
