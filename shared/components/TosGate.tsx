import { useCallback, useEffect, useRef, useState } from 'react'
import { useApi, ApiError, API_BASE } from '@shared/api/client'

// State returned by GET /api/me/tos. Field names mirror
// TosService.AcceptanceState (Java). We deliberately do NOT include the
// derived `accepted()` method from the Java record — Jackson 3
// serializes only record components, not derived methods, so it never
// crosses the wire. Frontend computes acceptance via isAccepted() below.
type TosState = {
  currentVersion: string
  acceptedVersion: string | null
  acceptedAt: string | null
}

// Quiet retries of the first status fetch before the error screen shows:
// about 15 seconds in total, enough to ride out a backend task restart.
const RETRY_DELAYS_MS = [500, 1500, 3000, 4000, 6000]

function isAccepted(s: TosState | null): boolean {
  return !!(s && s.acceptedVersion && s.acceptedVersion === s.currentVersion)
}

/**
 * Wraps any subtree that requires an accepted TOS. The hook runs once on
 * mount, hits `GET /api/me/tos`, and either renders `children` (already
 * accepted) or a blocking acceptance modal (not accepted yet).
 *
 * <p>Failure handling:
 * <ul>
 *   <li>First load fails (API restarting, gateway 503, network blip) →
 *       retried quietly a few times with backoff, then an inline error
 *       with a retry button. We don't fall through to children because
 *       we'd then 412 on every subsequent API call.</li>
 *   <li>A LATER re-check fails → ignored. Once acceptance is known the
 *       children stay mounted no matter what the status endpoint does.
 *       This gate wraps the whole signed-in app, so swapping it for an
 *       error screen on a transient failure threw the user out of their
 *       workspace (and lost its state) every time the API hiccupped.</li>
 *   <li>The backend returns 412 on a downstream API call (TOS version
 *       bumped after we initially accepted, or another tab accepted on
 *       our behalf) → callers can manually trigger a re-fetch via the
 *       global event {@code tos:reset}.</li>
 *   <li>The user dismisses the modal somehow → impossible; the modal is
 *       a true blocker (no close button, fixed inset-0 backdrop).</li>
 * </ul>
 *
 * <p>{@code accent} customizes the "Accept" button color per frontend
 * (purple for openbin, amber for openapk). Defaults to neutral indigo.
 */
export function TosGate({
  children,
  accent = 'indigo',
}: {
  children: React.ReactNode
  accent?: 'indigo' | 'purple' | 'amber'
}) {
  const api = useApi()
  const [state, setState] = useState<TosState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // `api` gets a new identity on every silent token renewal (every few
  // minutes). Reading it through a ref keeps `reload` stable, so a renewal
  // does not re-run the status check: the answer cannot change with the
  // token, and each extra run was another chance to fail.
  const apiRef = useRef(api)
  apiRef.current = api
  const stateRef = useRef<TosState | null>(null)
  // Bumped per reload so a slow, superseded attempt can't overwrite a newer one.
  const runRef = useRef(0)

  const reload = useCallback(async () => {
    const run = ++runRef.current
    const known = stateRef.current !== null
    if (!known) setLoading(true)
    setError(null)
    for (let attempt = 0; ; attempt++) {
      try {
        const s = await apiRef.current<TosState>('/api/me/tos')
        if (run !== runRef.current) return
        stateRef.current = s
        setState(s)
        setLoading(false)
        return
      } catch (e) {
        if (run !== runRef.current) return
        // Already past the gate: a failed re-check changes nothing.
        if (known) return
        // 4xx will not fix itself by waiting, except 401, which is the
        // window between an access token expiring and its renewal landing.
        const status = e instanceof ApiError ? e.status : 0
        const transient = status === 0 || status === 401 || status >= 500
        if (transient && attempt < RETRY_DELAYS_MS.length) {
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]))
          if (run !== runRef.current) return
          continue
        }
        setError(status
          ? `Could not load TOS status (HTTP ${status}). Try again in a moment.`
          : 'The API did not respond. Check your connection and try again.')
        setLoading(false)
        return
      }
    }
  }, [])

  useEffect(() => {
    void reload()
    // Unmount cancels any in-flight attempt and its pending retries.
    return () => { runRef.current++ }
  }, [reload])

  // Listen for `tos:reset` events fired elsewhere in the app when an API
  // call comes back with 412 — re-fetches state so the modal re-appears
  // without a page reload.
  useEffect(() => {
    const handler = () => void reload()
    window.addEventListener('tos:reset', handler)
    return () => window.removeEventListener('tos:reset', handler)
  }, [reload])

  if (loading && !state) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-500">
        Loading…
      </div>
    )
  }

  if (error && !state) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 p-6">
        <div className="max-w-md rounded border border-red-800 bg-red-950/40 p-4 text-sm text-red-200">
          <div className="font-semibold">Couldn't reach the platform.</div>
          <div className="mt-1 text-red-300">{error}</div>
          <button
            onClick={() => void reload()}
            className="mt-3 rounded border border-red-700 px-3 py-1 text-xs hover:bg-red-900/40"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (state && !isAccepted(state)) {
    // The accept POST succeeded, so record it locally instead of asking the
    // server again: a failed re-check would leave the modal up forever.
    const accepted: TosState = { ...state, acceptedVersion: state.currentVersion, acceptedAt: new Date().toISOString() }
    return (
      <TosModal
        state={state}
        onAccepted={() => { stateRef.current = accepted; setState(accepted) }}
        accent={accent}
      />
    )
  }

  return <>{children}</>
}

const ACCENT_CLASSES: Record<'indigo' | 'purple' | 'amber', { btn: string; ring: string }> = {
  indigo: { btn: 'bg-indigo-500 hover:bg-indigo-400 text-white', ring: 'ring-indigo-700/40' },
  purple: { btn: 'bg-purple-500 hover:bg-purple-400 text-white', ring: 'ring-purple-700/40' },
  amber: { btn: 'bg-amber-500 hover:bg-amber-400 text-zinc-950', ring: 'ring-amber-700/40' },
}

function TosModal({
  state,
  onAccepted,
  accent,
}: {
  state: TosState
  onAccepted: () => void
  accent: 'indigo' | 'purple' | 'amber'
}) {
  const api = useApi()
  const [body, setBody] = useState<string | null>(null)
  const [posting, setPosting] = useState(false)
  const [scrolledToEnd, setScrolledToEnd] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  // Fetch the markdown text from the backend (NOT signed — the endpoint
  // is public so users in a pre-acceptance state can read it). Plain
  // `<pre>` rendering keeps this dependency-free; if we ever want
  // proper markdown rendering we can bring in a tiny renderer later.
  useEffect(() => {
    let cancelled = false
    fetch(`${API_BASE}/api/tos.md`)
      .then((r) => r.text())
      .then((t) => { if (!cancelled) setBody(t) })
      .catch((e) => { if (!cancelled) setBody(`(Could not load TOS text: ${(e as Error).message})`) })
    return () => { cancelled = true }
  }, [])

  // After the body renders, check whether the content actually overflows
  // its container. If it doesn't (small viewport, big screen, whatever),
  // there's no scroll for the user to perform — pre-enable the button so
  // we don't trap them in an undismissable modal.
  useEffect(() => {
    if (body === null) return
    const el = scrollRef.current
    if (!el) return
    if (el.scrollHeight - el.clientHeight < 24) {
      setScrolledToEnd(true)
    }
  }, [body])

  // Track scroll-to-end so we can require the user to scroll through
  // the whole TOS before the Accept button enables. Standard pattern
  // for compliance gates; protects against blind-click acceptance.
  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) {
      setScrolledToEnd(true)
    }
  }, [])

  const accept = useCallback(async () => {
    setPosting(true)
    setError(null)
    try {
      await api('/api/me/tos/accept', { method: 'POST' })
      onAccepted()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPosting(false)
    }
  }, [api, onAccepted])

  const ac = ACCENT_CLASSES[accent]

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-zinc-950/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tos-title"
    >
      <div className={`flex h-full max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl ring-1 ${ac.ring}`}>
        <div className="border-b border-zinc-800 p-4">
          <h2 id="tos-title" className="text-lg font-semibold text-zinc-100">
            Terms of Service
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Version <span className="font-mono text-zinc-400">{state.currentVersion}</span>
            {state.acceptedVersion && state.acceptedVersion !== state.currentVersion && (
              <span className="ml-2 text-amber-400">
                (Terms have been updated since your last acceptance.)
              </span>
            )}
          </p>
        </div>
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="min-h-0 flex-1 overflow-y-auto bg-zinc-950 p-5 text-[13px] leading-relaxed text-zinc-300"
        >
          {body === null ? (
            <div className="text-zinc-600">Loading TOS…</div>
          ) : (
            <pre className="whitespace-pre-wrap font-sans">{body}</pre>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900 p-4">
          <div className="min-w-0 flex-1 text-[11px] text-zinc-500">
            {!scrolledToEnd ? (
              <span>Scroll to the bottom to enable acceptance.</span>
            ) : error ? (
              <span className="text-red-400">{error}</span>
            ) : (
              <span>By clicking Accept you agree to the Terms above.</span>
            )}
          </div>
          <button
            type="button"
            disabled={!scrolledToEnd || posting}
            onClick={() => void accept()}
            className={`shrink-0 rounded px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${ac.btn}`}
          >
            {posting ? 'Accepting…' : 'I Accept'}
          </button>
        </div>
      </div>
    </div>
  )
}
