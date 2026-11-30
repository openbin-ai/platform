import { useState, type ComponentType, type ReactNode } from 'react'
import { useSamples } from '@shared/api/samples'

type LinkComponent = ComponentType<{ to: string; className?: string; children?: ReactNode }>

const STORAGE_KEY = 'openbin.sampleGuide.dismissed.v1'

const STEPS: { title: string; detail: string }[] = [
  { title: 'Open a function', detail: 'Pick one under Funcs on the left. The pseudocode opens in the middle.' },
  { title: 'Search the strings', detail: 'Open the Strings tab on the right and click a hit to jump to where it is used.' },
  { title: 'Rename something', detail: 'Hit Rename on a function once you know what it does. The name follows it everywhere.' },
  { title: 'Ask BINNY', detail: 'Open the BINNY tab and ask what a function does. This one needs your model key.' },
]

/**
 * "What to try" strip shown above the workspace when the open project is the
 * user's copy of a sample. Self-hides for every other project, and for good
 * once dismissed. The sample's own description is shown as the goal, so the
 * operator sets the task by editing the sample project, not this file.
 */
export function SampleGuide({ forkedFromId, Link }: { forkedFromId: string | null; Link: LinkComponent }) {
  const samples = useSamples()
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(STORAGE_KEY) === '1' } catch { return false }
  })
  const [open, setOpen] = useState(true)

  const sample = forkedFromId ? samples?.find((s) => s.id === forkedFromId) : undefined
  if (!sample || dismissed) return null

  function dismiss() {
    setDismissed(true)
    try { localStorage.setItem(STORAGE_KEY, '1') } catch { /* private mode: hidden for this visit only */ }
  }

  return (
    <section aria-label="Sample project guide" className="shrink-0 border-b border-amber-500/30 bg-amber-950/20 px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="rounded border border-amber-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
          Sample
        </span>
        <p className="min-w-0 flex-1 text-zinc-200">
          This is your own copy of <span className="font-medium text-zinc-50">{sample.name}</span>. Nothing you do here affects the original.
        </p>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="rounded px-2 py-1 text-xs text-zinc-300 hover:text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {open ? 'Hide steps' : 'What to try'}
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          Dismiss
        </button>
      </div>
      {open && (
        <div className="mt-2 pb-1">
          {sample.description && (
            <p className="mb-2 text-zinc-300"><span className="font-medium text-amber-300">Goal:</span> {sample.description}</p>
          )}
          <ol className="grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-2">
                <span className="mt-0.5 font-mono text-xs text-amber-300">{i + 1}</span>
                <span>
                  <span className="block text-zinc-100">{s.title}</span>
                  <span className="block text-xs text-zinc-400">{s.detail}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-zinc-400">
            Ready for your own binary?{' '}
            <Link to="/docs/cli/install" className="text-amber-400 hover:underline">Install the CLI</Link>
            {' '}and run <code className="font-mono text-zinc-200">openbin decompile ./sample.bin</code>.{' '}
            <Link to="/docs/workspace/navigating-code" className="text-amber-400 hover:underline">Workspace guide</Link>
          </p>
        </div>
      )}
    </section>
  )
}
