import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, useApi } from '@shared/api/client'

// The publisher's side of the BINNY plugin marketplace. Browsing is public
// and lives on openbin.ai/plugins; this is upload, review status, withdraw.

type Version = {
  version: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewNote: string | null
  submittedAt: string
  yanked: boolean
}
type Plugin = { id: string; name: string; downloads: number; takenDown: boolean; versions: Version[] }

const MAX_BYTES = 16 * 1024 * 1024
const MARKETPLACE = 'https://openbin.ai/plugins'
const DOCS = 'https://github.com/openbin-ai/binny/blob/main/docs/PLUGINS.md'

/** The server's own sentence when it sent one: it says what to fix. */
function reason(e: unknown): string {
  if (e instanceof ApiError) {
    const body = e.message.slice(e.message.indexOf('{'))
    try {
      const { message } = JSON.parse(body) as { message?: string }
      if (message) return message.charAt(0).toUpperCase() + message.slice(1)
    } catch { /* not JSON */ }
  }
  return 'That didn\'t go through. Check your connection and try again.'
}

export function Plugins() {
  const api = useApi()
  const [plugins, setPlugins] = useState<Plugin[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    setPlugins(await api<Plugin[]>('/api/plugins/mine'))
  }, [api])

  useEffect(() => {
    refresh().catch((e) => setError(reason(e)))
  }, [refresh])

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      setDone(await action())
      await refresh()
    } catch (e) {
      setError(reason(e))
    } finally {
      setBusy(false)
    }
  }

  function upload(file: File) {
    if (file.size > MAX_BYTES) {
      setDone(null)
      setError('That file is larger than 16 MB.')
      return
    }
    void run(async () => {
      const form = new FormData()
      form.append('file', file)
      return (await api<{ message: string }>('/api/plugins', { method: 'POST', body: form })).message
    })
  }

  function withdraw(p: Plugin, v: Version) {
    const why = prompt(`Withdraw ${p.id} ${v.version}? Nobody can install it after this, and you can't undo it.\n\nReason, shown on its page (optional):`)
    if (why === null) return
    void run(async () => {
      await api(`/api/plugins/${p.id}/versions/${v.version}/yank`, { method: 'POST', body: JSON.stringify({ reason: why }) })
      return `${p.id} ${v.version} is withdrawn.`
    })
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">Plugins</h1>
        <p className="mt-1 text-zinc-400">
          Publish a plugin for BINNY on the{' '}
          <a href={MARKETPLACE} className="text-amber-300 hover:underline">plugin marketplace</a>. We read every version
          before it goes public.{' '}
          <a href={DOCS} target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:underline">How to write one</a>
        </p>
      </div>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
        <p className="text-sm text-zinc-300">
          Build the file with <code className="font-mono text-amber-300">binny plugin pack &lt;folder&gt;</code>, then upload it here.
        </p>
        <input
          ref={input}
          type="file"
          accept=".bar"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) upload(f)
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="mt-3 rounded bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? 'Working…' : 'Upload a .bar file'}
        </button>
      </section>

      {error && <div role="alert" className="break-words rounded border border-red-900/60 bg-red-950/40 px-4 py-2 text-sm text-red-300">{error}</div>}
      {done && <div role="status" className="break-words rounded border border-emerald-900/60 bg-emerald-950/40 px-4 py-2 text-sm text-emerald-300">{done}</div>}

      {!plugins ? (
        !error && <p className="text-zinc-500">Loading…</p>
      ) : plugins.length === 0 ? (
        <p className="text-sm text-zinc-400">You haven't published a plugin yet.</p>
      ) : (
        plugins.map((p) => (
          <section key={p.id} className="rounded-lg border border-zinc-800 bg-zinc-900/40">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-800 px-4 py-3">
              <h2 className="break-words font-medium text-zinc-100">{p.name} <span className="font-mono text-xs text-zinc-500">{p.id}</span></h2>
              <span className="text-xs text-zinc-400">
                {p.downloads.toLocaleString()} {p.downloads === 1 ? 'download' : 'downloads'}
                {!p.takenDown && p.versions.some((v) => v.status === 'APPROVED') && (
                  <> · <a href={`${MARKETPLACE}/${p.id}`} className="text-amber-300 hover:underline">View page</a></>
                )}
              </span>
            </div>
            {p.takenDown && <p className="border-b border-zinc-800 px-4 py-2 text-sm text-red-300">We took this plugin down. Its page shows why.</p>}
            <ul className="divide-y divide-zinc-800">
              {p.versions.map((v) => (
                <li key={v.version} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="break-all font-mono text-zinc-200">{v.version}</span>
                  <Status v={v} takenDown={p.takenDown} />
                  <span className="text-xs text-zinc-500">sent {new Date(v.submittedAt).toLocaleDateString()}</span>
                  {v.status === 'APPROVED' && !v.yanked && !p.takenDown && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => withdraw(p, v)}
                      className="ml-auto rounded border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Withdraw…
                    </button>
                  )}
                  {v.reviewNote && <p className="w-full break-words text-zinc-400">Reviewer: {v.reviewNote}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function Status({ v, takenDown }: { v: Version; takenDown: boolean }) {
  if (v.yanked) return <span className="text-zinc-500">Withdrawn</span>
  if (v.status === 'APPROVED' && takenDown) return <span className="text-zinc-500">Taken down</span>
  if (v.status === 'APPROVED') return <span className="text-emerald-300">Public</span>
  if (v.status === 'REJECTED') return <span className="text-red-300">Not accepted</span>
  return <span className="text-amber-300">Waiting for review</span>
}
