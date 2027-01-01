import { useCallback, useEffect, useState } from 'react'
import { useApi } from '../api/client'
import { FILE_TAG } from '@shared/api/sourceRenames'
import { useCanEdit } from '@shared/components/ProjectRoleContext'

type RenameStatus = 'SUGGESTED' | 'APPLIED'

export type Rename = {
  id: string
  original: string
  suggested: string
  scope: string
  status: RenameStatus
  confidence: string
  sourcePath: string | null
  rationale: string | null
  createdAt: string
}

/**
 * Right-panel tab content for reviewing identifier renames, typed or AI-suggested.
 *
 * - SUGGESTED rows have a checkbox + "Apply selected" so the user reviews before
 *   anything mutates the served file content.
 * - APPLIED rows are listed below with an inline Unapply.
 * - `refreshKey` bumps refetch (parent increments after a successful suggest).
 * - `onMutation` fires whenever a rename row is added/changed/removed so the
 *   parent can re-fetch the currently-open file (its content reflects active
 *   renames server-side).
 */
export function Renames({
  projectId, refreshKey, onMutation,
}: {
  projectId: string
  refreshKey: number
  onMutation: () => void
}) {
  const api = useApi()
  const callerCanEdit = useCanEdit()
  const [items, setItems] = useState<Rename[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    setError(null)
    try {
      const list = await api<Rename[]>(`/api/projects/${projectId}/renames`)
      setItems(list)
      // Drop selections that no longer exist
      setSelected(prev => {
        const stillThere = new Set(list.map(r => r.id))
        const next = new Set<string>()
        for (const o of prev) if (stillThere.has(o)) next.add(o)
        return next
      })
    } catch (e) {
      setError((e as Error).message)
    }
  }, [api, projectId])

  useEffect(() => { void reload() }, [reload, refreshKey])

  async function applySelected() {
    if (selected.size === 0) return
    setBusy(true)
    setError(null)
    try {
      await api(`/api/projects/${projectId}/renames/apply`, {
        method: 'POST',
        body: JSON.stringify({ ids: Array.from(selected) }),
      })
      setSelected(new Set())
      await reload()
      onMutation()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function unapply(r: Rename) {
    if (!window.confirm(`Remove the rename "${r.original}" → "${r.suggested}"?`)) return
    setBusy(true)
    setError(null)
    try {
      await api(
        `/api/projects/${projectId}/renames/${r.id}`,
        { method: 'DELETE' },
      )
      await reload()
      onMutation()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <p className="p-3 text-xs text-red-400">Failed: {error}</p>
  if (items === null) return <p className="p-3 text-xs text-zinc-500">Loading…</p>

  const suggested = items.filter(i => i.status === 'SUGGESTED')
  const applied = items.filter(i => i.status === 'APPLIED')

  if (items.length === 0) {
    return (
      <div className="p-4 text-xs text-zinc-500">
        No renames yet. In a decompiled file, double-click a name to rename it, or use <strong>Suggest names</strong> above the code.
      </div>
    )
  }

  return (
    <div className="space-y-4 p-3">
      {suggested.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold text-zinc-100">
              Suggested ({suggested.length})
            </h3>
            <div className="flex gap-1">
              <button
                onClick={() => setSelected(new Set(suggested.map(s => s.id)))}
                className="text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Select all
              </button>
              <span className="text-[11px] text-zinc-600">·</span>
              <button
                onClick={() => setSelected(new Set())}
                disabled={selected.size === 0}
                className="text-[11px] text-zinc-400 hover:text-zinc-200 disabled:opacity-30"
              >
                Clear
              </button>
            </div>
          </div>
          <ul>
            {suggested.map(r => (
              <li
                key={r.id}
                className="border-t border-zinc-800 py-2"
              >
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={e => setSelected(prev => {
                      const next = new Set(prev)
                      if (e.target.checked) next.add(r.id)
                      else next.delete(r.id)
                      return next
                    })}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-1.5 text-xs">
                      <span className="font-mono text-zinc-400 line-through">{r.original}</span>
                      <span className="text-zinc-500">→</span>
                      <span className="font-mono text-purple-300">{r.suggested}</span>
                      <ScopePill scope={r.scope} />
                      <ConfPill confidence={r.confidence} />
                      {r.sourcePath && (
                        <span className="truncate text-[11px] text-zinc-400" title={r.sourcePath}>{r.sourcePath.split('/').pop()}</span>
                      )}
                    </div>
                    {r.rationale && (
                      <p className="mt-1 text-[12px] text-zinc-400">{r.rationale}</p>
                    )}
                  </div>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={applySelected}
              disabled={!callerCanEdit || busy || selected.size === 0}
              title={!callerCanEdit ? 'Viewer access — applying renames is owner/editor-only.' : undefined}
              className="rounded-sm bg-purple-600 px-3 py-1 text-xs font-medium text-white hover:bg-purple-500 disabled:opacity-50"
            >
              {busy ? 'Applying…' : `Apply selected (${selected.size})`}
            </button>
            <span className="text-[11px] text-zinc-600">
              Names of up to 3 letters change only in their own file; longer ones change everywhere.
            </span>
          </div>
        </section>
      )}

      {applied.length > 0 && (
        <section>
          <h3 className="mb-2 text-[11px] font-semibold text-zinc-100">
            Active ({applied.length})
          </h3>
          <ul className="space-y-1">
            {applied.map(r => (
              <li
                key={r.id}
                className="flex items-center gap-2 rounded-sm border border-emerald-900/40 bg-emerald-950/20 px-2 py-1.5 text-xs"
              >
                <span className="min-w-0 flex-1 truncate font-mono">
                  <span className="text-zinc-500 line-through">{r.original}</span>
                  <span className="mx-1 text-zinc-600">→</span>
                  <span className="text-emerald-200">{r.suggested}</span>
                </span>
                <span className="max-w-[40%] shrink-0 truncate text-[11px] text-zinc-400" title={fileOf(r) ?? undefined}>
                  {fileOf(r)?.split('/').pop() ?? 'every file'}
                </span>
                {callerCanEdit && (
                  <button
                    onClick={() => unapply(r)}
                    disabled={busy}
                    className="rounded-sm text-[12px] text-zinc-400 hover:text-red-300 disabled:opacity-30"
                    title="Unapply"
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** The one file an active rename applies in, or null for every file. */
function fileOf(r: Rename): string | null {
  return r.sourcePath?.startsWith(FILE_TAG) ? r.sourcePath.slice(FILE_TAG.length) : null
}

function ScopePill({ scope }: { scope: string }) {
  const styles: Record<string, string> = {
    class:  'bg-purple-950/60 text-purple-300',
    method: 'bg-sky-950/60 text-sky-300',
    field:  'bg-amber-950/60 text-amber-300',
  }
  return (
    <span className={`rounded-sm px-1.5 py-0.5 text-[11px] ${styles[scope] ?? 'bg-zinc-800 text-zinc-300'}`}>
      {scope}
    </span>
  )
}

function ConfPill({ confidence }: { confidence: string }) {
  const styles = confidence === 'high'
    ? 'bg-emerald-950/60 text-emerald-300'
    : 'bg-zinc-800 text-zinc-300'
  return <span className={`rounded-sm px-1.5 py-0.5 text-[11px] ${styles}`}>{confidence}</span>
}
