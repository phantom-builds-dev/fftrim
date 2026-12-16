import { useCallback, useState } from 'react'
import type { MediaInfo } from '@shared/types'

/**
 * A value that belongs to one clip, such as the mute toggle. It starts again
 * at its initial value when a new file loads, like the trim points and the
 * crop.
 */
export function useClipState<T>(info: MediaInfo | null, initial: T): [T, (value: T) => void] {
    const [state, setState] = useState({ info, value: initial })
    const value = state.info === info ? state.value : initial
    const set = useCallback((v: T) => setState({ info, value: v }), [info])
    return [value, set]
}
