import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { PageHero } from '../components/ui'
import { AccessBadge, Notice, OfficialBadge, PluginIcon } from '../components/plugins'
import { usePageMeta } from '../lib/usePageMeta'
import { inOrder, platformNames, usePublicApi, type PluginPage, type PluginSummary } from '../lib/plugins'
import { links } from '../site'

const SIZE = 24
const sorts = [
  { value: 'downloads', label: 'Most downloaded' },
  { value: 'new', label: 'Newest' },
]
const button =
  'rounded-md border border-zinc-700 bg-zinc-900/60 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-40'

export default function Plugins() {
  usePageMeta(
    'BINNY plugins: give the agent new hardware and tools | OpenBin',
    'Browse free plugins for BINNY, the open source reverse-engineering agent. Each one adds tools, skills and sometimes a new crew member.',
    '/plugins',
  )
  // The URL holds the search, so a result list can be shared and Back works.
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const sort = params.get('sort') === 'new' ? 'new' : 'downloads'
  const page = Math.max(0, (Number.parseInt(params.get('page') ?? '1', 10) || 1) - 1)
  const [attempt, setAttempt] = useState(0)
  const result = usePublicApi<PluginPage>(
    `/api/public/plugins?${new URLSearchParams({ q, sort, page: String(page), size: String(SIZE) })}`, attempt)

  const go = (next: { q?: string; sort?: string; page?: number }, replace = false) => {
    const to = { q, sort, page: 0, ...next }
    const p = new URLSearchParams()
    if (to.q) p.set('q', to.q)
    if (to.sort !== 'downloads') p.set('sort', to.sort)
    if (to.page) p.set('page', String(to.page + 1))
    setParams(p, { replace, preventScrollReset: true })
  }

  return (
    <>
      <PageHero
        label="Plugins"
        title="Give BINNY new hands."
        intro="A plugin teaches BINNY to use something it has no built-in support for, such as a radio or a debug probe. They are free, and anyone can publish one."
      />
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchBox current={q} onSearch={(text) => go({ q: text }, true)} />
          <label className="flex items-center gap-2 text-sm text-zinc-400">
            <span className="shrink-0">Sort by</span>
            <select
              value={sort}
              onChange={(e) => go({ sort: e.target.value })}
              className="w-full rounded-md border border-zinc-700 bg-black/60 px-3 py-2.5 text-base text-zinc-100 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400 sm:w-auto"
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

        <div className="mt-12 rounded-xl border border-zinc-800 bg-zinc-950/85 p-6 sm:p-8">
          <h2 className="text-xl font-semibold text-zinc-50">Made something useful?</h2>
          <p className="mt-2 max-w-3xl text-base leading-relaxed text-zinc-300">
            Publish it with <code className="font-mono text-amber-300">binny plugin publish</code>, or upload the .bar file in the app.
            We read every version before it appears here.
          </p>
          <div className="mt-5 flex flex-wrap gap-3 text-sm">
            <a href={`${links.app}/settings/plugins`} className="rounded-md bg-amber-400 px-5 py-2.5 font-semibold text-black transition hover:bg-amber-300">Upload a plugin</a>
            <a href={links.pluginDocs} target="_blank" rel="noopener noreferrer" className={`${button} px-5 py-2.5`}>How to write one</a>
          </div>
        </div>
      </section>
    </>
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
        className="block w-full rounded-md border border-zinc-700 bg-black/60 py-2.5 pl-10 pr-3.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
      />
    </form>
  )
}

const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

function Results({ result, q, onRetry, onClear }: {
  result: ReturnType<typeof usePublicApi<PluginPage>>
  q: string
  onRetry: () => void
  onClear: () => void
}) {
  const textButton = 'text-amber-400 underline-offset-4 hover:underline'
  if (result.state === 'loading') {
    return (
      <div role="status" aria-label="Loading plugins" className={grid}>
        {[0, 1, 2].map((i) => <div key={i} className="h-52 rounded-xl border border-zinc-800 bg-zinc-950/85 motion-safe:animate-pulse" />)}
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
      <Notice title="No plugins here yet.">The first ones are on their way.</Notice>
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
    <li className="relative flex flex-col rounded-xl border border-zinc-800 bg-zinc-950/85 p-5 transition focus-within:border-amber-400 hover:border-zinc-600">
      <div className="flex items-start gap-4">
        <PluginIcon plugin={p} className="h-12 w-12" />
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold leading-snug text-zinc-50">
            {/* The link covers the card, so the whole card is the target. */}
            <Link to={`/plugins/${p.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">{p.name}</Link>
          </h2>
          {p.official ? <OfficialBadge /> : <p className="truncate text-sm text-zinc-400">by {p.author.displayName}</p>}
        </div>
      </div>
      <p className="mt-4 line-clamp-3 flex-1 break-words text-base leading-relaxed text-zinc-300">{p.description}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {inOrder(p.access).map((a) => <AccessBadge key={a} access={a} />)}
      </div>
      <p className="mt-4 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
        {p.version} · {platformNames(p.platforms)} · {p.downloads.toLocaleString('en-US')} {p.downloads === 1 ? 'download' : 'downloads'}
      </p>
    </li>
  )
}
