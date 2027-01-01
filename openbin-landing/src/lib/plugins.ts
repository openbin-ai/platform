import { useEffect, useState } from 'react'
import { API_BASE } from '../site'

// The plugin marketplace's public API (PluginPublicController in core).
// Every string in these comes from a plugin's author: render it as text.

export type PluginSummary = {
  id: string
  name: string
  version: string | null // null = every version has been withdrawn
  description: string
  author: { id: string; displayName: string }
  official: boolean
  downloads: number
  platforms: string[]
  access: string[]
  updatedAt: string
  iconUrl: string | null
}

export type PluginPage = { items: PluginSummary[]; page: number; size: number; total: number }

export type PluginDetail = PluginSummary & {
  homepage: string | null
  license: string | null
  keywords: string[]
  permissions: string[]
  requires: string[]
  devices: { usb: string; product: string; name: string }[]
  server: { command: string; args: string[] }
  tools: { name: string; access: string }[]
  agent: { id: string; name: string; title: string; blurb: string } | null
  readme: string | null
  versions: {
    version: string
    sha256: string
    sizeBytes: number
    minBinny: string | null
    publishedAt: string
    yanked: boolean
    yankReason: string | null
  }[]
}

export type Loaded<T> =
  | { state: 'loading' }
  | { state: 'ok'; data: T }
  | { state: 'missing' }
  | { state: 'gone'; message: string }
  | { state: 'error' }

/** GETs a public API path. `attempt` is bumped to try again. */
export function usePublicApi<T>(path: string, attempt = 0): Loaded<T> {
  const key = `${attempt} ${path}`
  const [result, setResult] = useState<{ key: string; value: Loaded<T> } | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    const done = (value: Loaded<T>) => {
      if (!ctl.signal.aborted) setResult({ key, value })
    }
    fetch(API_BASE + path, { signal: ctl.signal })
      .then(async (r) => {
        if (r.ok) return done({ state: 'ok', data: (await r.json()) as T })
        if (r.status === 404) return done({ state: 'missing' })
        if (r.status === 410) return done({ state: 'gone', message: ((await r.json()) as { message?: string }).message ?? '' })
        done({ state: 'error' })
      })
      .catch(() => done({ state: 'error' }))
    return () => ctl.abort()
  }, [key, path])

  return result?.key === key ? result.value : { state: 'loading' }
}

export const ACCESS: Record<string, { label: string; meaning: string; className: string }> = {
  read: { label: 'Read', meaning: 'Observes. Changes nothing on the device.', className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  write: { label: 'Write', meaning: 'Changes the device or what is stored on it.', className: 'border-amber-500/50 bg-amber-500/10 text-amber-300' },
  transmit: { label: 'Transmit', meaning: 'Sends something over the air.', className: 'border-red-500/50 bg-red-500/10 text-red-300' },
}

/** Access levels from harmless to not. */
export function inOrder(access: string[]): string[] {
  return Object.keys(ACCESS).filter((a) => access.includes(a))
}

const PLATFORM: Record<string, string> = { linux: 'Linux', darwin: 'macOS', windows: 'Windows' }

export function platformNames(platforms: string[]): string {
  return platforms.length ? platforms.map((p) => PLATFORM[p] ?? p).join(', ') : 'Linux, macOS, Windows'
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}
