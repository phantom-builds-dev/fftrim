import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import {
    FileTextIcon as FileText,
    ArrowClockwiseIcon as ArrowClockwise
} from '@phosphor-icons/react'

interface Props {
    children: ReactNode
}

interface State {
    message: string | null
}

/**
 * Catches an error during rendering. After an uncaught error, React removes the
 * whole page, so without this the window is blank and shows no reason. The
 * message shows on screen and also goes to the log file, which the user is
 * asked to send.
 */
export default class ErrorBoundary extends Component<Props, State> {
    state: State = { message: null }

    static getDerivedStateFromError(err: unknown): State {
        return { message: err instanceof Error ? err.message : String(err) }
    }

    componentDidCatch(err: unknown, info: ErrorInfo): void {
        const stack = err instanceof Error ? (err.stack ?? err.message) : String(err)
        window.api.logError(`${stack}\n${info.componentStack ?? ''}`)
    }

    render(): ReactNode {
        const { message } = this.state
        if (message === null) return this.props.children

        return (
            <div className="crash">
                <div className="crash-inner">
                    <div className="crash-title">FFtrim ran into a problem</div>
                    <div className="crash-message mono">{message}</div>
                    <div className="crash-actions">
                        <button className="cta" onClick={() => window.location.reload()}>
                            <ArrowClockwise size={16} weight="bold" />
                            Reload
                        </button>
                        <button className="link" onClick={() => window.api.openLog()}>
                            <FileText size={13} weight="bold" />
                            Open log
                        </button>
                    </div>
                </div>
            </div>
        )
    }
}
