import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { useApi } from '@shared/api/client'
import { useTrySample, type OwnedProjectRef } from '@shared/api/samples'
import { belongsToApp } from '@shared/api/siblingApps'

/**
 * First-run checklist for the dashboard. Shows until every step is done or
 * the user dismisses it. Two steps are checked from the server (a saved API
 * key, a first project); the rest are ticked by the user and remembered in
 * localStorage, so the card never nags about something already done.
 *
 * When the app passes `onOpenProject` and the deployment has a sample
 * project, the list leads with "Try a sample project": one click forks it,
 * so a new user reaches the workspace before installing anything. A fork
 * does not count as "decompile your first binary".
 *
 * Renders nothing while the two requests are in flight; a failed request
 * only loses the auto-check for that step.
 */
type LinkComponent = ComponentType<{ to: string; className?: string; children?: ReactNode; onClick?: () => void }>

type Props = {
  app: 'openbin' | 'openapk'
  Link: LinkComponent
  /** Solid button classes for the app's accent (amber or purple). */
  accentButton: string
  /** Enables the sample step; called with the forked project's id. */
  onOpenProject?: (projectId: string) => void
}

type StepId = 'sample' | 'key' | 'cli' | 'project' | 'docs' | 'community'

type Step = {
  id: StepId
  title: string
  detail: ReactNode
  to: string
  action: string
  external?: boolean
  /** Runs instead of following `to`: the step is a button, not a link. */
  onAction?: () => void
  busy?: boolean
}

const noop = () => {}

export function GettingStarted({ app, Link, accentButton, onOpenProject }: Props) {
  const api = useApi()
  const storageKey = `${app}.gettingStarted.v1`

  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [hasProject, setHasProject] = useState<boolean | null>(null)
  const [owned, setOwned] = useState<OwnedProjectRef[] | null>(null)
  const [manual, setManual] = useState<Record<string, boolean>>(() => readManual(storageKey))
  const [dismissed, setDismissed] = useState<boolean>(() => readManual(storageKey).__dismissed === true)

  useEffect(() => {
    let cancelled = false
    api<unknown[]>('/api/credentials')
      .then((rows) => { if (!cancelled) setHasKey(rows.length > 0) })
      .catch(() => { if (!cancelled) setHasKey(false) })
    api<OwnedProjectRef[]>('/api/projects')
      .then((rows) => {
        if (cancelled) return
        setOwned(rows)
        // A fork is somebody else's analysis: it must not tick "decompile
        // your first binary", or the sample would end the onboarding. Nor
        // does a project that belongs to the other app (shared backend).
        setHasProject(rows.some((p) => !p.forkedFromId && belongsToApp(p.kind, app)))
      })
      .catch(() => { if (!cancelled) setHasProject(false) })
    return () => { cancelled = true }
  }, [api, app])

  const trySample = useTrySample(owned, onOpenProject ?? noop)
  const sample = onOpenProject ? trySample.sample : null
  const hasSampleFork = trySample.existingForkId !== null
  const openSample = trySample.open
  const sampleBusy = trySample.busy

  const steps = useMemo<Step[]>(() => {
    const thing = app === 'openapk' ? 'APK' : 'binary'
    const cmd = app === 'openapk' ? 'openbin apk ./app.apk' : 'openbin decompile ./sample.bin'
    const sampleStep: Step[] = sample ? [{
      id: 'sample',
      title: 'Try a sample project',
      detail: <>No install needed. Opens your own copy of <span className="text-zinc-100">{sample.name}</span> so you can read functions, strings and the call graph right now.</>,
      to: '',
      action: sampleBusy ? 'Opening…' : 'Open the sample',
      onAction: () => { void openSample() },
      busy: sampleBusy,
    }] : []
    return [
      ...sampleStep,
      {
        id: 'key',
        title: 'Add your model key',
        detail: 'BINNY runs on your own Anthropic, OpenAI, Bedrock or compatible key. Stored encrypted, used only for your calls.',
        to: '/settings/api-keys',
        action: 'Open API keys',
      },
      {
        id: 'cli',
        title: 'Install the CLI',
        detail: 'Decompiling runs on your machine. One command installs it; Docker must be running.',
        to: '/docs/cli/install',
        action: 'Install steps',
      },
      {
        id: 'project',
        title: `Decompile your first ${thing}`,
        detail: <>Run <code className="font-mono text-zinc-100">{cmd}</code> and open the URL it prints. That is your first project.</>,
        to: '/docs/start/first-project',
        action: 'How it works',
      },
      {
        id: 'docs',
        title: 'Learn the workspace',
        detail: 'Functions, strings, call graph, highlights, screenshots, BINNY. Ten minutes well spent.',
        to: '/docs/workspace/navigating-code',
        action: 'Read the guide',
      },
      {
        id: 'community',
        title: 'See what others published',
        detail: 'Reports from other researchers, forkable projects, and the weekly CTF.',
        to: '/community',
        action: 'Browse',
      },
    ]
  }, [app, sample, sampleBusy, openSample])

  if (dismissed) return null
  if (hasKey === null || hasProject === null) return null

  const done = (id: StepId) =>
    id === 'sample' ? hasSampleFork || manual[id] === true
    : id === 'key' ? hasKey || manual[id] === true
    : id === 'project' ? hasProject || manual[id] === true
    : manual[id] === true
  const doneCount = steps.filter((s) => done(s.id)).length
  if (doneCount === steps.length) return null

  function mark(id: StepId, value: boolean) {
    const nextManual = { ...manual, [id]: value }
    setManual(nextManual)
    writeManual(storageKey, nextManual)
  }
  function dismiss() {
    setDismissed(true)
    writeManual(storageKey, { ...manual, __dismissed: true })
  }

  return (
    <section aria-labelledby="getting-started-title" className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="getting-started-title" className="text-lg font-semibold text-zinc-50">Getting started</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {doneCount} of {steps.length} done. Each step takes a minute or two.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-md border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          Hide this
        </button>
      </div>

      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-label="Setup progress">
        <div className="h-full rounded-full bg-amber-400 transition-[width]" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      <ol className="mt-5 divide-y divide-zinc-800/80">
        {steps.map((s, i) => {
          const isDone = done(s.id)
          const auto = (s.id === 'key' && hasKey) || (s.id === 'project' && hasProject) || (s.id === 'sample' && hasSampleFork)
          return (
            <li key={s.id} className="flex gap-4 py-3.5 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => { if (!auto) mark(s.id, !isDone) }}
                aria-pressed={isDone}
                aria-label={`${isDone ? 'Mark not done' : 'Mark done'}: ${s.title}`}
                disabled={!!auto}
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isDone
                    ? 'border-amber-400 bg-amber-400 text-black'
                    : 'border-zinc-600 text-zinc-400 hover:border-zinc-400'
                } ${auto ? 'cursor-default' : ''}`}
              >
                {isDone ? '✓' : i + 1}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${isDone ? 'text-zinc-500 line-through decoration-zinc-600' : 'text-zinc-100'}`}>{s.title}</p>
                {!isDone && <p className="mt-0.5 text-sm text-zinc-400">{s.detail}</p>}
                {!isDone && s.id === 'sample' && trySample.error && (
                  <p role="alert" className="mt-1 text-sm text-red-400">{trySample.error}</p>
                )}
              </div>
              {!isDone && s.onAction && (
                <button
                  type="button"
                  onClick={s.onAction}
                  disabled={s.busy}
                  className={`self-center whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60 ${accentButton}`}
                >
                  {s.action}
                </button>
              )}
              {!isDone && !s.onAction && (
                <Link
                  to={s.to}
                  onClick={() => { if (s.id === 'docs' || s.id === 'community' || s.id === 'cli') mark(s.id, true) }}
                  className={`self-center whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${accentButton}`}
                >
                  {s.action}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function readManual(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

function writeManual(key: string, value: Record<string, boolean>) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or blocked storage: the card simply shows again next time.
  }
}
