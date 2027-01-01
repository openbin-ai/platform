import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import {
  inOrder, platformNames, pluginListPath, PLUGIN_AGENT_PROMPT, PLUGIN_DOCS,
  type PluginPage, type PluginSummary,
} from '@shared/api/plugins'
import { AccessBadge, CopyText, Notice, OfficialBadge, PluginIcon } from './ui'
import { useLoad } from './useLoad'

const SIZE = 24
const sorts = [
  { value: 'downloads', label: 'Most downloaded' },
  { value: 'new', label: 'Newest' },
]
const button =
  'rounded-md border border-zinc-700 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40'

/** Browse and search the plugins for BINNY. Public; publishing is under Settings. */
export function PluginStore() {
  // The URL holds the search, so a result list can be shared and Back works.
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const sort = params.get('sort') === 'new' ? 'new' : 'downloads'
  const page = Math.max(0, (Number.parseInt(params.get('page') ?? '1', 10) || 1) - 1)
  const [attempt, setAttempt] = useState(0)
  const result = useLoad<PluginPage>(pluginListPath({ q, sort, page, size: SIZE }), attempt)

  const go = (next: { q?: string; sort?: string; page?: number }, replace = false) => {
    const to = { q, sort, page: 0, ...next }
    const p = new URLSearchParams()
    if (to.q) p.set('q', to.q)
    if (to.sort !== 'downloads') p.set('sort', to.sort)
    if (to.page) p.set('page', String(to.page + 1))
    setParams(p, { replace, preventScrollReset: true })
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100">Plugins</h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            A plugin teaches BINNY to use something it has no built-in support for, such as a radio or a debug probe.
            They are free, and anyone can publish one.
          </p>
        </div>
        <Link to="/settings/plugins" className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">Publish a plugin</Link>
      </header>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox current={q} onSearch={(text) => go({ q: text }, true)} />
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          <span className="shrink-0">Sort by</span>
          <select
            value={sort}
            onChange={(e) => go({ sort: e.target.value })}
            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none sm:w-auto"
          >
            {sorts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <Results result={result} q={q} onRetry={() => setAttempt((n) => n + 1)} onClear={() => go({ q: '' })} />

      {result.state === 'ok' && result.data.total > SIZE && (
        <nav aria-label="Pages" className="mt-8 flex items-center justify-between">
          <button type="button" className={button} disabled={page === 0} onClick={() => go({ page: page - 1 })}>Previous</button>
          <span className="text-sm text-zinc-400">Page {page + 1} of {Math.ceil(result.data.total / SIZE)}</span>
          <button type="button" className={button} disabled={(page + 1) * SIZE >= result.data.total} onClick={() => go({ page: page + 1 })}>Next</button>
        </nav>
      )}

      <section className="mt-10 rounded-lg border border-zinc-800 bg-zinc-900/40 p-6">
        <h2 className="text-lg font-semibold text-zinc-100">Build one with your coding agent</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Paste this into Claude Code, Codex, Cursor or any agent that can edit files and run commands.
        </p>
        <div className="mt-4 max-w-3xl"><CopyText text={PLUGIN_AGENT_PROMPT} /></div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-400">
          When you are happy with it, publish it with <code className="font-mono text-amber-300">binny plugin publish</code> or upload
          the .bar file. We read every version before it appears here.{' '}
          <a href={PLUGIN_DOCS} target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:underline">Plugin reference</a>
        </p>
      </section>
    </div>
  )
}

/** Searches shortly after typing stops, or at once on Enter. */
function SearchBox({ current, onSearch }: { current: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(current)
  // Follow the URL when something else changed the search (Back, "Show all").
  const [seen, setSeen] = useState(current)
  if (seen !== current) {
    setSeen(current)
    if (text.trim() !== current) setText(current)
  }
  useEffect(() => {
    if (text.trim() === current) return
    const t = setTimeout(() => onSearch(text.trim()), 350)
    return () => clearTimeout(t)
  }, [text, current, onSearch])
  return (
    <form role="search" className="relative flex-1" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()) }}>
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
      <input
        type="search"
        aria-label="Search plugins"
        placeholder="Search plugins"
        maxLength={100}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="block w-full rounded-md border border-zinc-700 bg-zinc-900 py-2.5 pl-10 pr-3.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
      />
    </form>
  )
}

const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

function Results({ result, q, onRetry, onClear }: {
  result: ReturnType<typeof useLoad<PluginPage>>
  q: string
  onRetry: () => void
  onClear: () => void
}) {
  const textButton = 'text-amber-400 underline-offset-4 hover:underline'
  if (result.state === 'loading') {
    return (
      <div role="status" aria-label="Loading plugins" className={grid}>
        {[0, 1, 2].map((i) => <div key={i} className="h-52 rounded-lg border border-zinc-800 bg-zinc-900/40 motion-safe:animate-pulse" />)}
      </div>
    )
  }
  if (result.state !== 'ok') {
    return (
      <Notice title="The plugin list didn't load.">
        <button type="button" onClick={onRetry} className={textButton}>Try again</button>
      </Notice>
    )
  }
  if (!result.data.items.length) {
    return q ? (
      <Notice title={`No plugins match "${q}".`}>
        <button type="button" onClick={onClear} className={textButton}>Show all plugins</button>
      </Notice>
    ) : (
      <Notice title="No plugins here yet.">The first ones are on their way. You can build one yourself below.</Notice>
    )
  }
  return (
    <ul className={grid}>
      {result.data.items.map((p) => <PluginCard key={p.id} p={p} />)}
    </ul>
  )
}

function PluginCard({ p }: { p: PluginSummary }) {
  return (
    <li className="relative flex flex-col rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 transition focus-within:border-amber-400 hover:border-zinc-600">
      <div className="flex items-start gap-4">
        <PluginIcon plugin={p} className="h-12 w-12" />
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold leading-snug text-zinc-100">
            {/* The link covers the card, so the whole card is the target. */}
            <Link to={`/plugins/${p.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">{p.name}</Link>
          </h2>
          {p.official ? <OfficialBadge /> : <p className="truncate text-sm text-zinc-400">by {p.author.displayName}</p>}
        </div>
      </div>
      <p className="mt-4 line-clamp-3 flex-1 break-words text-sm leading-relaxed text-zinc-300">{p.description}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {inOrder(p.access).map((a) => <AccessBadge key={a} access={a} />)}
      </div>
      <p className="mt-4 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
        {p.version} · {platformNames(p.platforms)} · {p.downloads.toLocaleString('en-US')} {p.downloads === 1 ? 'download' : 'downloads'}
      </p>
    </li>
  )
}
