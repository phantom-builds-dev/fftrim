import type { JSX, ReactNode } from 'react'

interface Props {
    collapsed: boolean
    children: ReactNode
}

/**
 * The controls below the timeline. The user can hide them.
 */
export default function ControlsPanel({ collapsed, children }: Props): JSX.Element | null {
    if (collapsed) return null

    return <section className="controls">{children}</section>
}
