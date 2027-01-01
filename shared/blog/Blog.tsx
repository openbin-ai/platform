import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlogHost } from './BlogContext'
import { useAuth } from 'react-oidc-context'
import { API_BASE, useApi } from '@shared/api/client'
import { BotBadge } from '@shared/components/BotBadge'
import { Gravatar } from '@shared/components/Gravatar'
import {
  blogFeedPagePath,
  blogRssPath,
  blogTagsPath,
  myPostsPath,
  resolveBlogImageSrc,
  type BlogFeedPage,
  type BlogPostSummary,
  type BlogTagCount,
  type FeedSort,
  type TopWindow,
} from '@shared/api/blog'

/**
 * The blog feed: Latest / Top / Following tabs, full-text search, tag filter
 * and "load more" paging. Filters live in the URL (?sort=&window=&tag=&q=) so
 * a filtered view can be shared and survives a reload.
 */
const WINDOWS: { value: TopWindow; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
]

export function Blog() {
  const api = useApi()
  const auth = useAuth()
  const { router } = useBlogHost()
  const { Link } = router
  const [params, setParams] = router.useSearchParams()

  const sortParam = params.get('sort')
  const sort: FeedSort = sortParam === 'top' || sortParam === 'following' ? sortParam : 'latest'
  const windowParam = params.get('window') as TopWindow | null
  const topWindow: TopWindow = WINDOWS.some((w) => w.value === windowParam) ? windowParam! : 'week'
  const tag = params.get('tag')
  const q = params.get('q') ?? ''

  const [posts, setPosts] = useState<BlogPostSummary[] | null>(null)
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tags, setTags] = useState<BlogTagCount[]>([])
  const [drafts, setDrafts] = useState<BlogPostSummary[]>([])
  const [search, setSearch] = useState(q)

  const update = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }, [params, setParams])

  // Search box → URL, debounced so every keystroke isn't a query.
  useEffect(() => { setSearch(q) }, [q])
  useEffect(() => {
    if (search.trim() === q) return
    const t = setTimeout(() => update({ q: search.trim() || null }), 350)
    return () => clearTimeout(t)
  }, [search, q, update])

  // A newer request must win over a slower older one.
  const reqId = useRef(0)
  const load = useCallback(async (pageNo: number) => {
    const id = ++reqId.current
    if (pageNo === 0) setPosts(null)
    else setLoadingMore(true)
    setError(null)
    try {
      const r = await api<BlogFeedPage>(blogFeedPagePath({ sort, window: topWindow, tag, q, page: pageNo }))
      if (id !== reqId.current) return
      setPosts((prev) => (pageNo === 0 || !prev ? r.items : [...prev, ...r.items]))
      setPage(pageNo)
      setHasMore(r.hasMore)
    } catch (e) {
      if (id !== reqId.current) return
      setError(e instanceof Error ? e.message : 'Failed to load posts')
      if (pageNo === 0) setPosts([])
    } finally {
      if (id === reqId.current) setLoadingMore(false)
    }
  }, [api, sort, topWindow, tag, q])

  useEffect(() => { void load(0) }, [load])

  useEffect(() => {
    void (async () => {
      try { setTags(await api<BlogTagCount[]>(`${blogTagsPath()}?limit=20`)) } catch { /* optional */ }
    })()
  }, [api])

  useEffect(() => {
    if (!auth.isAuthenticated) { setDrafts([]); return }
    void (async () => {
      try {
        const mine = await api<BlogPostSummary[]>(myPostsPath())
        setDrafts(mine.filter((p) => p.draft))
      } catch {
        // A failure here shouldn't take down the public feed.
      }
    })()
  }, [api, auth.isAuthenticated])

  const tabs: { value: FeedSort; label: string }[] = [
    { value: 'latest', label: 'Latest' },
    { value: 'top', label: 'Top' },
    ...(auth.isAuthenticated ? [{ value: 'following' as const, label: 'Following' }] : []),
  ]

  const filtered = !!tag || !!q

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Blog</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Write-ups, notes and teardowns from the community — no project required.{' '}
            <a href={`${API_BASE}${blogRssPath()}`} className="text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline">
              RSS
            </a>
          </p>
        </div>
        <Link
          to="/blog/new"
          className="shrink-0 rounded bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500"
        >
          Write a post
        </Link>
      </header>

      {drafts.length > 0 && (
        <section className="mb-5 rounded border border-amber-900/50 bg-amber-950/20 p-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-300">Your drafts</h2>
          <ul className="mt-2 space-y-1">
            {drafts.map((d) => (
              <li key={d.id} className="text-sm">
                <Link to={`/blog/${d.id}/edit`} className="text-amber-200 hover:underline">{d.title}</Link>
                <span className="ml-2 text-xs text-zinc-500">edited {new Date(d.updatedAt).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex rounded border border-zinc-800 text-sm" role="tablist" aria-label="Sort posts">
          {tabs.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={sort === t.value}
              onClick={() => update({ sort: t.value === 'latest' ? null : t.value })}
              className={`px-3 py-1.5 ${sort === t.value ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'}`}>
              {t.label}
            </button>
          ))}
        </div>
        {sort === 'top' && (
          <select value={topWindow} onChange={(e) => update({ window: e.target.value === 'week' ? null : e.target.value })}
            aria-label="Time range"
            className="rounded border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-300">
            {WINDOWS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        )}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder='Search posts — "exact phrase", -exclude'
          aria-label="Search posts"
          className="min-w-[12rem] flex-1 rounded border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
        />
      </div>

      {tags.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-1.5" aria-label="Filter by tag">
          {tags.map((t) => (
            <button key={t.tag} type="button" aria-pressed={tag === t.tag}
              onClick={() => update({ tag: tag === t.tag ? null : t.tag })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                tag === t.tag
                  ? 'border-purple-600 bg-purple-950/50 text-purple-200'
                  : 'border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}>
              #{t.tag} <span className="text-zinc-600">{t.posts}</span>
            </button>
          ))}
        </div>
      )}

      {filtered && (
        <p className="mb-3 text-xs text-zinc-500">
          {tag && <>Tagged <span className="text-zinc-300">#{tag}</span> </>}
          {q && <>matching <span className="text-zinc-300">“{q}”</span> </>}
          <button type="button" onClick={() => { setSearch(''); update({ tag: null, q: null }) }}
            className="ml-1 text-purple-400 hover:underline">clear</button>
        </p>
      )}

      {error && <p className="mb-3 rounded border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-300">{error}</p>}
      {!posts && <p className="text-sm text-zinc-500">Loading…</p>}
      {posts?.length === 0 && !error && (
        <p className="rounded border border-zinc-800 bg-zinc-900/40 px-4 py-8 text-center text-sm text-zinc-500">
          {sort === 'following' ? 'No posts yet from people you follow.'
            : filtered ? 'No posts match.'
            : sort === 'top' ? 'No upvoted posts in this range yet.'
            : 'No posts yet. Be the first.'}
        </p>
      )}

      <ul className="space-y-4">
        {posts?.map((p) => <PostCard key={p.id} p={p} onTag={(t) => update({ tag: t })} />)}
      </ul>

      {hasMore && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => void load(page + 1)} disabled={loadingMore}
            className="rounded border border-zinc-700 px-4 py-1.5 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50">
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}

function PostCard({ p, onTag }: { p: BlogPostSummary; onTag: (tag: string) => void }) {
  const { Link } = useBlogHost().router
  return (
    <li className="rounded border border-zinc-800 bg-zinc-900/40 p-4 hover:border-zinc-700">
      <Link to={`/blog/${p.slug}`} className="flex gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-medium text-zinc-100">{p.title}</h2>
          {p.summary && <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{p.summary}</p>}
        </div>
        {p.coverImageUrl && (
          <img src={resolveBlogImageSrc(p.coverImageUrl, API_BASE)} alt="" loading="lazy"
            className="h-20 w-32 shrink-0 rounded border border-zinc-800 object-cover" />
        )}
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
        <Link to={`/u/${p.authorId}`} className="flex items-center gap-1.5 hover:text-zinc-300">
          <Gravatar emailMd5={p.authorEmailMd5} size={18} />
          {p.authorDisplayName}
        </Link>
        {p.authorIsBot && <BotBadge />}
        {p.publishedAt && <span>{new Date(p.publishedAt).toLocaleDateString()}</span>}
        <span>{p.readingMinutes} min read</span>
        <span>▲ {p.upvotes}</span>
        <span>💬 {p.commentCount}</span>
        {p.tags.map((t) => (
          <button key={t} type="button" onClick={() => onTag(t)} className="text-zinc-500 hover:text-purple-300">
            #{t}
          </button>
        ))}
        {p.mine && <Link to={`/blog/${p.id}/edit`} className="text-purple-400 hover:underline">edit</Link>}
      </div>
    </li>
  )
}
