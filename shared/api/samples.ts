// "Try a sample" projects: operator-picked public BIN projects a new user
// can fork from the dashboard instead of installing the CLI first.
// GET /api/public/samples only lists ids that are forkable right now, so an
// empty array means "hide every entry point".

import { useCallback, useEffect, useState } from 'react'
import { API_BASE, useApi } from './client'

export type SampleProject = {
  id: string
  name: string
  description: string | null
  arch: string | null
  executableFormat: string | null
  sizeBytes: number
}

/** The slice of a project row the sample flow needs from GET /api/projects. */
export type OwnedProjectRef = { id: string; kind?: string | null; forkedFromId?: string | null }

// One request per page load, shared by every entry point (checklist step,
// empty states, the workspace guide). A failure caches as "no samples":
// the feature is optional, so it must never surface an error of its own.
let cached: Promise<SampleProject[]> | null = null

export function fetchSamples(): Promise<SampleProject[]> {
  if (!cached) {
    cached = fetch(`${API_BASE}/api/public/samples`)
      .then((r) => (r.ok ? (r.json() as Promise<SampleProject[]>) : []))
      .catch(() => [])
  }
  return cached
}

export function useSamples(): SampleProject[] | null {
  const [samples, setSamples] = useState<SampleProject[] | null>(null)
  useEffect(() => {
    let cancelled = false
    void fetchSamples().then((s) => { if (!cancelled) setSamples(s) })
    return () => { cancelled = true }
  }, [])
  return samples
}

/** The user's existing copy of a sample, so a second click reopens it instead of forking again. */
export function findSampleFork(sample: SampleProject, owned: OwnedProjectRef[] | null): string | null {
  return owned?.find((p) => p.forkedFromId === sample.id)?.id ?? null
}

/**
 * Open the first available sample: reuse the caller's fork when they have
 * one, otherwise fork it. `sample` is null while loading or when the
 * deployment has none, in which case callers render nothing.
 */
export function useTrySample(owned: OwnedProjectRef[] | null, onOpen: (projectId: string) => void) {
  const api = useApi()
  const samples = useSamples()
  const sample = samples && samples.length > 0 ? samples[0] : null
  const existingForkId = sample ? findSampleFork(sample, owned) : null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = useCallback(async () => {
    if (!sample || busy) return
    if (existingForkId) { onOpen(existingForkId); return }
    setBusy(true)
    setError(null)
    try {
      const fork = await api<{ id: string }>(`/api/projects/${sample.id}/fork`, { method: 'POST' })
      onOpen(fork.id)
    } catch {
      setError('Could not open the sample. Try again in a moment.')
      setBusy(false)
    }
  }, [api, sample, existingForkId, busy, onOpen])

  return { sample, existingForkId, open, busy, error }
}
