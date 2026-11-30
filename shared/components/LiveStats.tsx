import { useEffect, useState } from 'react'
import { API_BASE } from '../api/client'

/**
 * The registered-researcher count from GET /api/public/stats on the shared
 * backend. The API caches for a minute; the strip shows the exact figure,
 * no rounding, because a real number is more convincing than "7k+". The
 * endpoint also returns online and public-report counts, which the
 * homepage deliberately does not show.
 *
 * The strip reserves its height before the fetch resolves and renders
 * nothing on failure. A zero would say the opposite of what this strip is
 * for.
 *
 * openbin-landing/src/components/LiveStats.tsx is the same component with
 * the API base hardcoded (the static site has no runtime config). Keep the
 * two in step.
 */
const STATS_URL = `${API_BASE}/api/public/stats`

type Stats = { users: number }

export function LiveStats() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    fetch(STATS_URL, { signal: ctl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((s: Stats) => setStats(s))
      .catch(() => {})
    return () => ctl.abort()
  }, [])

  return (
    <dl
      aria-live="polite"
      className="mt-10 flex min-h-[4.5rem] flex-wrap items-center justify-center gap-x-10 gap-y-4"
    >
      {stats && (
        <Stat value={stats.users} label="researchers" />
      )}
    </dl>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  const shown = useCountUp(value)
  return (
    <div className="flex flex-col items-center">
      <dd className="order-1 font-mono text-3xl font-semibold tabular-nums tracking-tight text-zinc-50 sm:text-4xl">
        {shown.toLocaleString('en-US')}
      </dd>
      <dt className="order-2 mt-1 font-mono text-xs uppercase tracking-[0.2em] text-zinc-400">
        {label}
      </dt>
    </div>
  )
}

/** Ramps 0 → target over ~1.2s with ease-out; jumps straight there under prefers-reduced-motion. */
function useCountUp(target: number, ms = 1200) {
  // Reduced motion: start at the target so there is no ramp to skip. The
  // Stat only mounts once the fetch has resolved, so target never changes.
  const [n, setN] = useState(() => (prefersReducedMotion() ? target : 0))
  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      setN(Math.round(target * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return n
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
