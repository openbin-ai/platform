import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { API_BASE, ApiError, useApi } from '@shared/api/client'
import { useBlogHost } from './BlogContext'
import { useScrollSync } from './useScrollSync'
import {
  createPostPath,
  deletePostPath,
  normalizeTag,
  ownPostPath,
  postImagesPath,
  publishPostPath,
  resolveBlogImageSrc,
  updatePostPath,
  type BlogPostDetail,
} from '@shared/api/blog'
import {
  altFromFilename,
  codeBlock,
  insert,
  link,
  prefixLines,
  replaceToken,
  wrap,
  type Edit,
} from '@shared/api/mdFormat'

/**
 * Write or edit a post.
 *
 * Plain markdown in a <textarea> on purpose: researchers already write in
 * markdown, and a native textarea keeps undo, spellcheck and mobile keyboards
 * working. The toolbar and shortcuts only rewrite the text (mdFormat.ts).
 *
 * Saving:
 *  - Drafts autosave to the server a couple of seconds after typing stops.
 *    The draft row is created on first save (or first image paste — an image
 *    needs a post to belong to).
 *  - Published posts do NOT autosave: a half-finished edit would go live.
 *    They save on "Update post" / Ctrl+S.
 *  - Every change is also mirrored to localStorage, so a crash, an expired
 *    session or a failed save never loses text; it's offered back on reload.
 */

const AUTOSAVE_MS = 2500
const UNTITLED = 'Untitled draft'
const IMAGE_RE = /^image\/(png|jpeg|gif|webp)$/

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'
type Backup = { title: string; summary: string; body: string; cover?: string | null; tags?: string[]; at: number }
const MAX_TAGS = 5
/**
 * Split view: two panes of equal, bounded height, each scrolling on its own.
 * 14rem is the app header, footer and banner plus the sticky toolbar, so both
 * panes fit on screen. Below md the panes stack and grow with the page.
 */
const SPLIT_PANE = 'md:h-[calc(100dvh-14rem)] md:min-h-[20rem] md:resize-none'

const backupKey = (id: string | undefined) => `openbin.blog.backup.${id ?? 'new'}`

function readBackup(id: string | undefined): Backup | null {
  try {
    const raw = localStorage.getItem(backupKey(id))
    return raw ? (JSON.parse(raw) as Backup) : null
  } catch {
    return null
  }
}

export function BlogEditor() {
  const { Markdown, router } = useBlogHost()
  const { id: routeId } = router.useParams()
  const api = useApi()
  const nav = router.useNavigate()

  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [body, setBody] = useState('')
  const [cover, setCover] = useState<string | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [coverBusy, setCoverBusy] = useState(false)
  const coverRef = useRef<HTMLInputElement | null>(null)
  const [post, setPost] = useState<BlogPostDetail | null>(null)
  const [loading, setLoading] = useState(!!routeId)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [view, setView] = useState<'split' | 'write' | 'preview'>('split')
  const [restore, setRestore] = useState<Backup | null>(null)

  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const sync = useScrollSync(taRef, body, view === 'split' && !loading)
  // Refs mirror state for async code (save queue, uploads) that must see the
  // latest values rather than the ones captured when it started.
  const postRef = useRef<BlogPostDetail | null>(null)
  const latest = useRef({ title, summary, body, cover, tags })
  latest.current = { title, summary, body, cover, tags }
  const createRef = useRef<Promise<BlogPostDetail> | null>(null)
  const saveChain = useRef<Promise<unknown>>(Promise.resolve())
  const dirtyRef = useRef(false)
  // What the server last confirmed. Edits equal to it aren't edits (this also
  // keeps the load itself from registering as a change).
  const savedSnap = useRef(JSON.stringify({ title: '', summary: '', body: '', cover: null, tags: [] }))
  const snap = (v: { title: string; summary: string; body: string; cover: string | null; tags: string[] }) =>
    JSON.stringify({ title: v.title, summary: v.summary, body: v.body, cover: v.cover, tags: v.tags })

  const setPostBoth = (p: BlogPostDetail | null) => { postRef.current = p; setPost(p) }

  // ─── load ──────────────────────────────────────────────────────────────

  useEffect(() => {
    // After the first autosave we replace /blog/new with /blog/:id/edit; the
    // post is already in memory, so don't reload over what's being typed.
    if (routeId && postRef.current?.id === routeId) return
    if (!routeId) {
      const b = readBackup(undefined)
      if (b && (b.title || b.body)) setRestore(b)
      return
    }
    setLoading(true)
    void (async () => {
      try {
        const detail = await api<BlogPostDetail>(ownPostPath(routeId))
        setPostBoth(detail)
        const loaded = {
          title: detail.title === UNTITLED ? '' : detail.title,
          summary: detail.summary ?? '',
          body: detail.bodyMd,
          cover: detail.coverImageUrl,
          tags: detail.tags ?? [],
        }
        savedSnap.current = snap(loaded)
        setTitle(loaded.title)
        setSummary(loaded.summary)
        setBody(loaded.body)
        setCover(loaded.cover)
        setTags(loaded.tags)
        setSaveState('saved')
        const b = readBackup(routeId)
        if (b && b.at > Date.parse(detail.updatedAt) &&
            (b.body !== detail.bodyMd || b.title !== detail.title || b.summary !== (detail.summary ?? ''))) {
          setRestore(b)
        }
      } catch (e) {
        setError(e instanceof ApiError && e.status === 404 ? 'Post not found.' : 'Failed to load post.')
      } finally {
        setLoading(false)
      }
    })()
  }, [api, routeId])

  // ─── save ──────────────────────────────────────────────────────────────

  const payload = () => {
    const { title: t, summary: s, body: b, cover: c, tags: g } = latest.current
    return JSON.stringify({ title: t.trim() || UNTITLED, summary: s.trim(), bodyMd: b, coverImageUrl: c, tags: g })
  }

  /** Make sure a server row exists; creates the draft at most once. */
  const ensurePost = useCallback(async (): Promise<BlogPostDetail> => {
    if (postRef.current) return postRef.current
    if (!createRef.current) {
      createRef.current = api<BlogPostDetail>(createPostPath(), { method: 'POST', body: payload() })
        .then((created) => {
          setPostBoth(created)
          localStorage.removeItem(backupKey(undefined))
          nav(`/blog/${created.id}/edit`, { replace: true })
          return created
        })
        .finally(() => { createRef.current = null })
    }
    return createRef.current
  }, [api, nav])

  /** Push current content. Serialized so saves never overtake each other. */
  const save = useCallback((): Promise<BlogPostDetail | null> => {
    const run = async () => {
      const { title: t, body: b } = latest.current
      if (!postRef.current && !t.trim() && !b.trim()) return null
      const sent = snap(latest.current)
      setSaveState('saving')
      dirtyRef.current = false
      try {
        const existed = !!postRef.current
        let saved = await ensurePost()
        if (existed) {
          saved = await api<BlogPostDetail>(updatePostPath(saved.id), { method: 'PUT', body: payload() })
          setPostBoth(saved)
        }
        savedSnap.current = sent
        if (snap(latest.current) === sent) localStorage.removeItem(backupKey(saved.id))
        setSavedAt(new Date())
        setSaveState(dirtyRef.current ? 'dirty' : 'saved')
        return saved
      } catch (e) {
        dirtyRef.current = true
        setSaveState('error')
        setError(e instanceof Error ? `Couldn't save: ${e.message}` : "Couldn't save")
        return null
      }
    }
    const next = saveChain.current.then(run, run)
    saveChain.current = next
    return next
  }, [api, ensurePost])

  // Edit → mark dirty, mirror to localStorage, and (drafts only) autosave.
  useEffect(() => {
    if (loading || snap({ title, summary, body, cover, tags }) === savedSnap.current) return
    dirtyRef.current = true
    setSaveState('dirty')
    try {
      localStorage.setItem(backupKey(postRef.current?.id),
        JSON.stringify({ title, summary, body, cover, tags, at: Date.now() } satisfies Backup))
    } catch { /* quota — the server copy still exists */ }
    const isLive = postRef.current && !postRef.current.draft
    if (isLive) return
    const t = setTimeout(() => { void save() }, AUTOSAVE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, summary, body, cover, tags])

  // Warn before leaving with unsaved work.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current || uploads > 0) { e.preventDefault(); e.returnValue = '' }
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [uploads])

  const publish = useCallback(async (on: boolean) => {
    if (!latest.current.title.trim()) { setError('Give the post a title before publishing.'); return }
    if (!latest.current.body.trim()) { setError('Write something before publishing.'); return }
    if (uploads > 0) { setError('Wait for images to finish uploading.'); return }
    setBusy(true)
    setError(null)
    try {
      const saved = await save()
      if (!saved) return
      const after = await api<BlogPostDetail>(publishPostPath(saved.id, on), { method: 'POST' })
      setPostBoth(after)
      if (on) nav(`/blog/${after.slug}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to publish')
    } finally {
      setBusy(false)
    }
  }, [api, nav, save, uploads])

  const remove = useCallback(async () => {
    const p = postRef.current
    if (!p) return
    if (!confirm('Delete this post and its images? This cannot be undone.')) return
    try {
      await api(deletePostPath(p.id), { method: 'DELETE' })
      dirtyRef.current = false
      localStorage.removeItem(backupKey(p.id))
      nav('/blog')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete')
    }
  }, [api, nav])

  // ─── editing helpers ───────────────────────────────────────────────────

  /**
   * Apply an edit through execCommand('insertText') where the browser allows
   * it, so toolbar actions land on the native undo stack (Ctrl+Z works);
   * fall back to setting state.
   */
  const apply = useCallback((fn: (e: Edit) => Edit) => {
    const ta = taRef.current
    if (!ta) return
    const cur = { value: ta.value, start: ta.selectionStart, end: ta.selectionEnd }
    const next = fn(cur)
    let p = 0
    while (p < cur.value.length && p < next.value.length && cur.value[p] === next.value[p]) p++
    let s = 0
    while (s < cur.value.length - p && s < next.value.length - p &&
           cur.value[cur.value.length - 1 - s] === next.value[next.value.length - 1 - s]) s++
    ta.focus()
    ta.setSelectionRange(p, cur.value.length - s)
    const ok = document.execCommand?.('insertText', false, next.value.slice(p, next.value.length - s))
    if (!ok || ta.value !== next.value) setBody(next.value)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(next.start, next.end)
    })
  }, [])

  const uploadImages = useCallback(async (files: File[]) => {
    const imgs = files.filter((f) => IMAGE_RE.test(f.type))
    if (imgs.length === 0) return
    setError(null)
    for (const f of imgs) {
      if (f.size > 10 * 1024 * 1024) { setError(`${f.name} is over 10 MB.`); continue }
      const token = `![Uploading ${altFromFilename(f.name)}…](uploading-${Math.random().toString(36).slice(2, 10)})`
      apply((e) => insert(e, (e.start > 0 && e.value[e.start - 1] !== '\n' ? '\n' : '') + token + '\n'))
      setUploads((n) => n + 1)
      try {
        const p = await ensurePost()
        const fd = new FormData()
        fd.append('file', f)
        const r = await api<{ url: string }>(postImagesPath(p.id), { method: 'POST', body: fd })
        setBody((b) => replaceToken(b, token, `![${altFromFilename(f.name)}](${r.url})`))
      } catch (e) {
        setBody((b) => replaceToken(b, token + '\n', ''))
        setError(e instanceof Error ? `Image upload failed: ${e.message}` : 'Image upload failed')
      } finally {
        setUploads((n) => n - 1)
      }
    }
  }, [api, apply, ensurePost])

  const uploadCover = useCallback(async (f: File | undefined) => {
    if (!f) return
    if (!IMAGE_RE.test(f.type)) { setError('Cover must be a PNG, JPEG, GIF or WebP image.'); return }
    if (f.size > 10 * 1024 * 1024) { setError(`${f.name} is over 10 MB.`); return }
    setCoverBusy(true)
    setError(null)
    try {
      const p = await ensurePost()
      const fd = new FormData()
      fd.append('file', f)
      const r = await api<{ url: string }>(postImagesPath(p.id), { method: 'POST', body: fd })
      setCover(r.url)
    } catch (e) {
      setError(e instanceof Error ? `Cover upload failed: ${e.message}` : 'Cover upload failed')
    } finally {
      setCoverBusy(false)
    }
  }, [api, ensurePost])

  const ingestTextFile = useCallback(async (file: File) => {
    if (file.size > 2_000_000) {
      setError('That file is over 2 MB. If it is really a post, paste the part you want to publish.')
      return
    }
    const text = await file.text()
    setError(null)
    // A leading "# Heading" is almost always the title; lift it so the author
    // doesn't retype it, and drop it from the body to avoid a double heading.
    if (!latest.current.title.trim()) {
      const m = /^\s*#\s+(.+)$/m.exec(text)
      if (m) {
        setTitle(m[1].trim())
        setBody(text.replace(m[0], '').replace(/^\s*\n/, ''))
        return
      }
      setTitle(file.name.replace(/\.(md|markdown|txt|text)$/i, ''))
    }
    setBody(text)
  }, [])

  const ingestFiles = useCallback((list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? [])
    if (files.length === 0) return
    const text = files.find((f) => /\.(md|markdown|txt|text)$/i.test(f.name))
    if (text) { void ingestTextFile(text); return }
    if (files.some((f) => IMAGE_RE.test(f.type))) { void uploadImages(files); return }
    setError('Drop images (PNG, JPEG, GIF, WebP) or a .md / .txt file.')
  }, [ingestTextFile, uploadImages])

  const actions = useMemo(() => [
    { key: 'b', label: 'B', title: 'Bold (Ctrl+B)', cls: 'font-bold', run: (e: Edit) => wrap(e, '**') },
    { key: 'i', label: 'I', title: 'Italic (Ctrl+I)', cls: 'italic', run: (e: Edit) => wrap(e, '_') },
    { key: null, label: 'H2', title: 'Heading', cls: '', run: (e: Edit) => prefixLines(e, '## ') },
    { key: null, label: 'H3', title: 'Subheading', cls: '', run: (e: Edit) => prefixLines(e, '### ') },
    { key: 'k', label: 'Link', title: 'Link (Ctrl+K)', cls: '', run: link },
    { key: 'e', label: '`code`', title: 'Inline code (Ctrl+E)', cls: 'font-mono', run: (e: Edit) => wrap(e, '`', '`', 'code') },
    { key: null, label: '```', title: 'Code block', cls: 'font-mono', run: (e: Edit) => codeBlock(e) },
    { key: null, label: '❝', title: 'Quote', cls: '', run: (e: Edit) => prefixLines(e, '> ') },
    { key: null, label: '• List', title: 'Bulleted list', cls: '', run: (e: Edit) => prefixLines(e, '- ') },
    { key: null, label: '1. List', title: 'Numbered list', cls: '', run: (e: Edit) => prefixLines(e, '1. ') },
  ], [])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === 's') { e.preventDefault(); void save(); return }
    const a = actions.find((x) => x.key === k && !e.shiftKey)
    if (a) { e.preventDefault(); apply(a.run) }
  }

  // ─── render ────────────────────────────────────────────────────────────

  const isLive = !!post && !post.draft

  if (loading) return <p className="mx-auto max-w-6xl px-4 py-8 text-sm text-zinc-500">Loading…</p>

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-medium text-zinc-400">
            {post ? (post.draft ? 'Draft' : 'Published post') : 'New post'}
          </h1>
          <SaveBadge state={saveState} savedAt={savedAt} live={isLive} uploads={uploads} />
        </div>
        <div className="flex items-center gap-2">
          {isLive ? (
            <>
              <button type="button" onClick={() => void publish(false)} disabled={busy}
                className="rounded border border-amber-800 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-950/40 disabled:opacity-50">
                Unpublish
              </button>
              <button type="button" onClick={() => void save()} disabled={busy || saveState === 'saving'}
                className="rounded bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50">
                Update post
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void publish(true)} disabled={busy}
              className="rounded bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50">
              {busy ? 'Publishing…' : 'Publish'}
            </button>
          )}
          {post && (
            <button type="button" onClick={() => void remove()}
              className="rounded px-2 py-1 text-xs text-zinc-500 hover:text-red-400">
              Delete
            </button>
          )}
        </div>
      </header>

      {restore && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-sky-900/60 bg-sky-950/30 px-3 py-2 text-sm text-sky-200">
          <span>You have unsaved changes from {new Date(restore.at).toLocaleString()}.</span>
          <span className="flex gap-2">
            <button type="button" className="rounded bg-sky-700 px-2 py-1 text-xs text-white hover:bg-sky-600"
              onClick={() => {
                setTitle(restore.title); setSummary(restore.summary); setBody(restore.body)
                if (restore.cover !== undefined) setCover(restore.cover)
                if (restore.tags) setTags(restore.tags)
                setRestore(null)
              }}>
              Restore
            </button>
            <button type="button" className="rounded px-2 py-1 text-xs text-sky-300 hover:text-white"
              onClick={() => { localStorage.removeItem(backupKey(post?.id)); setRestore(null) }}>
              Discard
            </button>
          </span>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-3 flex items-start justify-between gap-3 rounded border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-300">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs text-red-400 hover:text-red-200">Dismiss</button>
        </p>
      )}

      {isLive && (
        <p className="mb-3 text-xs text-zinc-500">
          Live at <a href={`/blog/${post.slug}`} className="text-purple-400 hover:underline">/blog/{post.slug}</a>.
          Edits stay private until you press <span className="text-zinc-300">Update post</span>.
        </p>
      )}

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title"
        aria-label="Title"
        maxLength={300}
        className="w-full bg-transparent px-1 py-1 text-3xl font-semibold text-zinc-100 placeholder:text-zinc-700 focus:outline-none"
      />
      <input
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        placeholder="One-line summary for the feed and link previews (optional)"
        aria-label="Summary"
        maxLength={500}
        className="mt-1 w-full bg-transparent px-1 py-1 text-sm text-zinc-400 placeholder:text-zinc-700 focus:outline-none"
      />

      <TagInput tags={tags} onChange={setTags} />

      <div className="mt-2 px-1">
        {cover ? (
          <div className="group relative">
            <img src={resolveBlogImageSrc(cover, API_BASE)} alt="Cover"
              className="max-h-64 w-full rounded border border-zinc-800 object-cover" />
            <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button type="button" onClick={() => coverRef.current?.click()}
                className="rounded bg-zinc-900/90 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-800">Change</button>
              <button type="button" onClick={() => setCover(null)}
                className="rounded bg-zinc-900/90 px-2 py-1 text-xs text-zinc-200 hover:text-red-300">Remove</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => coverRef.current?.click()} disabled={coverBusy}
            className="text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-50">
            {coverBusy ? 'Uploading cover…' : '+ Add cover image (shown on the feed and link previews)'}
          </button>
        )}
        <input ref={coverRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden"
          onChange={(e) => { void uploadCover(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      <div className="sticky top-0 z-10 mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-zinc-800 bg-zinc-950/95 py-1.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Formatting">
          {actions.map((a) => (
            <ToolButton key={a.label} title={a.title} onClick={() => apply(a.run)} disabled={view === 'preview'}>
              <span className={a.cls}>{a.label}</span>
            </ToolButton>
          ))}
          <ToolButton title="Insert images (or paste / drop them)" onClick={() => fileRef.current?.click()} disabled={view === 'preview'}>
            Image
          </ToolButton>
        </div>
        <div className="flex rounded border border-zinc-800 text-xs" role="group" aria-label="View">
          {(['write', 'split', 'preview'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`px-2.5 py-1 capitalize ${view === v ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'} ${v === 'split' ? 'hidden md:block' : ''}`}>
              {v}
            </button>
          ))}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/gif,image/webp,.md,.markdown,.txt,.text,text/markdown,text/plain"
        className="hidden"
        onChange={(e) => { ingestFiles(e.target.files); e.target.value = '' }}
      />

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); ingestFiles(e.dataTransfer.files) }}
        className={`mt-3 grid gap-4 ${view === 'split' ? 'md:grid-cols-2' : 'grid-cols-1'}`}
      >
        {view !== 'preview' && (
          <div>
            <textarea
              ref={taRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={onKeyDown}
              onScroll={sync.onEditorScroll}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData.files)
                if (files.some((f) => IMAGE_RE.test(f.type))) {
                  e.preventDefault()
                  void uploadImages(files)
                }
              }}
              placeholder={'Write in markdown.\n\nPaste or drop screenshots straight in — they upload automatically.\nPaste a public OpenBin project or report link on its own line to embed a live card; a SHA-256 on its own line gets lookup links.\nDrop a .md file to import it.'}
              aria-label="Post body (markdown)"
              spellCheck
              className={`min-h-[65vh] w-full resize-y rounded border bg-zinc-950 px-4 py-3 font-mono text-[15px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:outline-none ${view === 'split' ? SPLIT_PANE : ''} ${
                dragging ? 'border-purple-500 bg-purple-950/10' : 'border-zinc-800 focus:border-zinc-700'
              }`}
            />
            <div className="mt-1 flex items-center justify-between text-xs text-zinc-600">
              <span>Markdown · Ctrl+B / I / K / E · Ctrl+S saves</span>
              <span>{wordCount(body).toLocaleString()} words · {Math.max(1, Math.ceil(wordCount(body) / 220))} min read</span>
            </div>
          </div>
        )}

        {view !== 'write' && (
          <div ref={sync.paneRef} className={`min-h-[65vh] overflow-y-auto overscroll-contain rounded border border-zinc-800 bg-zinc-900/30 px-5 py-4 ${view === 'split' ? SPLIT_PANE : ''}`}>
            {title.trim() && <h1 className="mb-4 text-2xl font-semibold text-zinc-100">{title}</h1>}
            <div ref={sync.contentRef} className="prose prose-invert prose-sm max-w-none text-[1rem] prose-zinc prose-headings:text-zinc-200 prose-a:text-purple-400 prose-img:rounded prose-img:border prose-img:border-zinc-800">
              {body.trim()
                ? <Markdown anchors embeds onBlocks={sync.onBlocks}>{body}</Markdown>
                : <p className="text-sm text-zinc-600">Preview appears here.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Chips: Enter / comma / Tab commits, Backspace on empty removes the last. */
function TagInput({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const commit = (raw: string) => {
    const parts = raw.split(',').map(normalizeTag).filter((t): t is string => !!t)
    const next = [...tags]
    for (const t of parts) if (!next.includes(t) && next.length < MAX_TAGS) next.push(t)
    if (next.length !== tags.length) onChange(next)
    setDraft('')
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 px-1">
      {tags.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded-full border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300">
          #{t}
          <button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}
            className="text-zinc-500 hover:text-red-300">×</button>
        </span>
      ))}
      {tags.length < MAX_TAGS && (
        <input
          value={draft}
          onChange={(e) => {
            if (e.target.value.includes(',')) commit(e.target.value)
            else setDraft(e.target.value)
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === 'Tab') && draft.trim()) { e.preventDefault(); commit(draft) }
            else if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1))
          }}
          onBlur={() => { if (draft.trim()) commit(draft) }}
          placeholder={tags.length ? 'Add tag' : 'Add up to 5 tags (malware, arm64, firmware…)'}
          aria-label="Tags"
          className="min-w-[10rem] flex-1 bg-transparent py-1 text-xs text-zinc-300 placeholder:text-zinc-700 focus:outline-none"
        />
      )}
    </div>
  )
}

function wordCount(s: string): number {
  const t = s.trim()
  return t ? t.split(/\s+/).length : 0
}

function ToolButton({ title, onClick, disabled, children }: {
  title: string; onClick: () => void; disabled?: boolean; children: ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault() /* keep the textarea selection */}
      onClick={onClick}
      disabled={disabled}
      className="min-w-[2rem] rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
    >
      {children}
    </button>
  )
}

function SaveBadge({ state, savedAt, live, uploads }: {
  state: SaveState; savedAt: Date | null; live: boolean; uploads: number
}) {
  let text: string
  let cls = 'text-zinc-500'
  if (uploads > 0) text = `Uploading ${uploads} image${uploads > 1 ? 's' : ''}…`
  else if (state === 'saving') text = 'Saving…'
  else if (state === 'error') { text = 'Not saved — kept locally'; cls = 'text-red-400' }
  else if (state === 'dirty') { text = live ? 'Unpublished changes' : 'Unsaved changes'; cls = live ? 'text-amber-400' : 'text-zinc-500' }
  else if (state === 'saved' && savedAt) text = `Saved ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  else if (state === 'saved') text = 'Saved'
  else return null
  return <span className={`text-xs ${cls}`} aria-live="polite">{text}</span>
}
