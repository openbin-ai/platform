import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApi } from '../api/client'
import { FILE_TAG, sourceRenamer, type RenameEntry } from '@shared/api/sourceRenames'

/** R8 reuses names this short for unrelated symbols, so they default to one file. */
const SHORT_NAME = 3

/**
 * Rename an identifier in the open file, or change/undo the rename it already
 * has. `shown` is the name on screen, which may itself be a rename.
 */
export function RenameJavaSymbol({ projectId, path, shown, onClose, onChanged }: {
  projectId: string
  path: string
  shown: string
  onClose: () => void
  onChanged: () => void
}) {
  const api = useApi()
  const [current, setCurrent] = useState<RenameEntry | null | undefined>(undefined)
  const [draft, setDraft] = useState(shown)
  const [fileOnly, setFileOnly] = useState(shown.length <= SHORT_NAME)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement | null>(null)
  const original = current?.original ?? shown

  useEffect(() => {
    let off = false
    api<RenameEntry[]>(`/api/projects/${projectId}/renames`)
      .then((all) => {
        if (off) return
        const found = sourceRenamer(all).sourceOf(path, shown)
        setCurrent(found)
        if (found) setFileOnly(!!found.sourcePath?.startsWith(FILE_TAG))
      })
      .catch((e) => { if (!off) setError((e as Error).message) })
    return () => { off = true }
  }, [api, projectId, path, shown])

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const name = draft.trim()
  const scopeChanged = !!current && fileOnly !== !!current.sourcePath?.startsWith(FILE_TAG)
  const canSave = current !== undefined && !busy && !!name && (name !== shown || scopeChanged)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onChanged()
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const remove = () => api(`/api/projects/${projectId}/renames/${current!.id}`, { method: 'DELETE' })

  function save() {
    if (!canSave) return
    if (!/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name)) {
      setError('Use letters, digits, _ or $, and don\'t start with a digit.')
      return
    }
    if (name === original) { void run(remove); return }
    const scopeRef = fileOnly ? FILE_TAG + path : undefined
    void run(async () => {
      const saved = await api<RenameEntry>(`/api/projects/${projectId}/renames/manual`, {
        method: 'POST',
        body: JSON.stringify({ original, suggested: name, scope: 'symbol', scopeRef }),
      })
      // Saved under another scope: the old row would still apply there.
      if (current && saved.id !== current.id) await remove()
    })
  }

  return createPortal(
    <div
      className="workbench fixed inset-0 z-[10000] flex items-start justify-center bg-black/70 p-4 pt-[20vh]"
      role="dialog" aria-modal="true" aria-label="Rename symbol"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <form
        onSubmit={(e) => { e.preventDefault(); save() }}
        className="w-full max-w-sm rounded-sm border border-zinc-700 bg-zinc-900 p-4 shadow-2xl"
      >
        <h2 className="text-sm font-semibold text-zinc-100">Rename symbol</h2>
        <p className="mt-1 truncate font-mono text-[11px] text-zinc-400">
          {original}{current && <> → {current.suggested}</>}
        </p>
        <input
          ref={input} value={draft} disabled={busy} spellCheck={false} aria-label="New name"
          onChange={(e) => { setDraft(e.target.value); setError(null) }}
          className="mt-3 w-full rounded-sm border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono text-[13px] text-zinc-100 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
        />
        <fieldset className="mt-3 space-y-1 text-[12px] text-zinc-300">
          <label className="flex items-center gap-2">
            <input type="radio" name="rename-scope" checked={fileOnly} onChange={() => setFileOnly(true)} /> Only in {path.split('/').pop()}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="rename-scope" checked={!fileOnly} onChange={() => setFileOnly(false)} /> In every file
          </label>
        </fieldset>
        <p className="mt-2 text-[11px] text-zinc-500">
          {!fileOnly && original.length <= SHORT_NAME
            ? `Every "${original}" in the app will change, including unrelated ones.`
            : `Every "${original}" in ${fileOnly ? 'this file' : 'the app'} will change. Text in quotes stays as it is.`}
        </p>
        {error && <p className="mt-2 text-[11px] text-red-400" role="alert">{error}</p>}
        <div className="mt-3 flex items-center gap-2">
          {current && (
            <button type="button" disabled={busy} onClick={() => void run(remove)} className="mr-auto rounded px-2 py-1 text-[12px] text-red-300 hover:bg-zinc-800">
              Restore original
            </button>
          )}
          <button type="button" onClick={onClose} disabled={busy} className="ml-auto rounded px-3 py-1 text-[12px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200">
            Cancel
          </button>
          <button type="submit" disabled={!canSave} className="rounded-sm bg-purple-600 px-3 py-1 text-[12px] font-medium text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? 'Saving…' : 'Rename'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
