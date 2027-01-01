import { useEffect, useState } from 'react'
import { ApiError, useApi } from '@shared/api/client'

export type Loaded<T> =
  | { state: 'loading' }
  | { state: 'ok'; data: T }
  | { state: 'missing' }
  | { state: 'gone'; message: string | null }
  | { state: 'error' }

/** GETs an API path. Bump `attempt` to try again. */
export function useLoad<T>(path: string, attempt = 0): Loaded<T> {
  const api = useApi()
  const key = `${attempt} ${path}`
  const [result, setResult] = useState<{ key: string; value: Loaded<T> } | null>(null)

  useEffect(() => {
    let stale = false
    const done = (value: Loaded<T>) => { if (!stale) setResult({ key, value }) }
    api<T>(path)
      .then((data) => done({ state: 'ok', data }))
      .catch((e: unknown) => {
        const status = e instanceof ApiError ? e.status : 0
        if (status === 404) return done({ state: 'missing' })
        if (status === 410) return done({ state: 'gone', message: (e as ApiError).reason })
        done({ state: 'error' })
      })
    return () => { stale = true }
  }, [api, key, path])

  return result?.key === key ? result.value : { state: 'loading' }
}
