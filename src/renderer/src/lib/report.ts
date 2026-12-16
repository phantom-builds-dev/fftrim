/**
 * Sends errors that React does not catch to the log: errors in event handlers
 * and timers, and rejected promises. Otherwise they go only to the devtools
 * console. ErrorBoundary catches errors during rendering, and this catches all
 * other errors.
 */
export function reportUncaught(): void {
    window.addEventListener('error', (e) => {
        window.api.logError(e.error instanceof Error ? (e.error.stack ?? e.message) : e.message)
    })
    window.addEventListener('unhandledrejection', (e) => {
        const reason: unknown = e.reason
        window.api.logError(
            reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)
        )
    })
}
