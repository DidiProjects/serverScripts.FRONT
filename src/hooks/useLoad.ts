import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/services/api'

export type Load<T> =
  | { state: 'loading' }
  | { state: 'error'; error: ApiError }
  | { state: 'ready'; data: T }

function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError('internal_error', 0)
}

/**
 * Runs `loader` on mount, whenever `deps` change and on `reload()`, as in trem.FRONT. State is
 * only set from the promise, never synchronously in the effect (React Compiler rule), and a stale
 * answer (deps changed meanwhile) is dropped.
 */
export function useLoad<T>(loader: () => Promise<T>, deps: readonly unknown[] = []) {
  const [result, setResult] = useState<Load<T>>({ state: 'loading' })
  const [round, setRound] = useState(0)

  useEffect(() => {
    let active = true
    loader().then(
      (data) => active && setResult({ state: 'ready', data }),
      (error: unknown) => active && setResult({ state: 'error', error: asApiError(error) }),
    )
    return () => {
      active = false
    }
    // The loader reads `deps`; reload() is the way to run it again with the same ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, ...deps])

  const reload = useCallback(() => setRound((r) => r + 1), [])
  const set = useCallback((data: T) => setResult({ state: 'ready', data }), [])

  return { result, reload, set }
}
