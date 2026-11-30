import { useMemo, useRef, useState } from 'react'
import { ApiError, useApi } from '@shared/api/client'
import {
  buildIndex, findReferences, fmtAddr, parseAddr, parseSize, toIdent, validateMemoryMap,
  LIMITS, type MemoryMap, type MemoryRef, type MemoryRegion, type RegionKind,
} from '@shared/api/memoryMap'
import { parseSvd, SvdError, SVD_MAX_BYTES, type SvdImport } from '@shared/api/svd'

type LoadedBlock = { name: string; start: string; end: string }

type Props = {
  projectId: string
  map: MemoryMap
  onSaved: (map: MemoryMap) => void
  canEdit: boolean
  /** Functions with their ORIGINAL pseudocode (before register names are substituted). */
  functions: ReadonlyArray<{ name: string; decompiled: string | null }>
  /** Blocks the binary itself loads; a new region overlapping one is flagged. */
  loadedBlocks: ReadonlyArray<LoadedBlock>
  onSelect: (fn: string, hint?: { pseudoLine?: number }) => void
  showNames: boolean
  onShowNames: (v: boolean) => void
}

const KIND_LABEL: Record<RegionKind, string> = { peripheral: 'Peripheral', ram: 'RAM', rom: 'ROM', other: 'Other' }
/** Rows rendered per expanded region; the rest is summarized, so one hot register cannot flood the DOM. */
const MAX_REF_ROWS = 300

/** The server's reason out of an ApiError ("400 : {json}"), else a generic line. */
function reason(e: unknown): string {
  if (e instanceof ApiError) {
    const at = e.message.indexOf('{')
    if (at >= 0) {
      try {
        const j = JSON.parse(e.message.slice(at)) as { message?: string }
        if (j.message) return j.message
      } catch { /* not JSON */ }
    }
    if (e.status === 413) return 'That map is too large to save.'
    if (e.status === 429) return 'Too many saves in a minute. Wait a moment and try again.'
  }
  return 'Could not save the memory map. Try again.'
}

function fmtSize(n: number): string {
  if (n >= 1024 * 1024 && n % (1024 * 1024) === 0) return `${n / 1024 / 1024} MB`
  if (n >= 1024 && n % 1024 === 0) return `${n / 1024} KB`
  return `${n} B`
}

function rangeOf(r: MemoryRegion): string {
  const start = parseAddr(r.start) ?? 0n
  return `${fmtAddr(start)} to ${fmtAddr(start + BigInt(r.size) - 1n)}`
}

/**
 * Memory map editor + reference browser for the workspace inspector.
 *
 * A region is an address range the firmware uses but the image does not
 * contain (peripherals, RAM). Defining one makes every access into it show
 * up here, grouped by register, and (optionally) renames the decompiler's
 * generated globals to REGION.REGISTER in the code view. It is a display
 * layer: the analysis itself is not re-run.
 */
export function MemoryMapPanel({
  projectId, map, onSaved, canEdit, functions, loadedBlocks, onSelect, showNames, onShowNames,
}: Props) {
  const api = useApi()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<{ file: string; svd: SvdImport; picked: Set<string>; keep: boolean } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const index = useMemo(() => buildIndex(map), [map])
  const scan = useMemo(() => findReferences(functions, index), [functions, index])
  const refsByRegion = useMemo(() => {
    const m = new Map<string, MemoryRef[]>()
    for (const r of scan.refs) {
      const list = m.get(r.regionName)
      if (list) list.push(r)
      else m.set(r.regionName, [r])
    }
    return m
  }, [scan])

  const registerTotal = useMemo(() => map.regions.reduce((n, r) => n + r.registers.length, 0), [map])

  async function save(next: MemoryMap): Promise<boolean> {
    const problems = validateMemoryMap(next)
    if (problems.length > 0) { setError(problems.slice(0, 4).join(' ')); return false }
    setBusy(true)
    setError(null)
    try {
      const saved = await api<MemoryMap>(`/api/projects/${projectId}/memory-map`, {
        method: 'PUT',
        body: JSON.stringify(next),
      })
      onSaved(saved)
      return true
    } catch (e) {
      setError(reason(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    if (file.size > SVD_MAX_BYTES) { setError('That file is larger than 32 MB.'); return }
    try {
      const svd = parseSvd(await file.text())
      setPending({ file: file.name, svd, picked: new Set(svd.peripherals.map((p) => p.name)), keep: false })
    } catch (e) {
      setError(e instanceof SvdError ? e.message : 'Could not read that file as SVD.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return map.regions
    return map.regions.filter((r) =>
      r.name.toLowerCase().includes(q) || r.start.toLowerCase().includes(q) ||
      r.registers.some((g) => g.name.toLowerCase().includes(q)))
  }, [map, filter])

  if (pending) {
    return (
      <SvdPicker
        pending={pending}
        existing={map}
        busy={busy}
        error={error}
        onChange={setPending}
        onCancel={() => { setPending(null); setError(null) }}
        onImport={async (regions) => {
          const ok = await save({ regions, source: `${pending.svd.device} (${pending.file})`.slice(0, 120) })
          if (ok) setPending(null)
        }}
      />
    )
  }

  return (
    <div className="flex h-full flex-col text-xs">
      <div className="space-y-2 border-b border-zinc-800 p-2">
        <p className="text-zinc-400">
          {map.regions.length === 0
            ? 'Define the memory this firmware talks to but does not contain (peripherals, RAM) to see every access into it.'
            : <>{map.regions.length} {map.regions.length === 1 ? 'region' : 'regions'}, {registerTotal} registers, {scan.refs.length}{scan.truncated ? '+' : ''} references{map.source ? <> · from <span className="text-zinc-300">{map.source}</span></> : null}</>}
        </p>
        {canEdit && (
          <div className="flex flex-wrap gap-1.5">
            <input ref={fileRef} type="file" accept=".svd,.xml,text/xml,application/xml" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
              className="rounded border border-amber-600 bg-amber-950/40 px-2 py-1 font-medium text-amber-200 hover:bg-amber-900/40 disabled:opacity-50">
              Import SVD file
            </button>
            <button type="button" disabled={busy} onClick={() => { setAdding((a) => !a); setError(null) }}
              className="rounded border border-zinc-700 px-2 py-1 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50">
              {adding ? 'Cancel' : 'Add region'}
            </button>
            {map.regions.length > 0 && (
              <button type="button" disabled={busy}
                onClick={() => { if (window.confirm(`Remove all ${map.regions.length} regions from this project?`)) void save({ regions: [], source: null }) }}
                className="rounded border border-zinc-800 px-2 py-1 text-zinc-400 hover:border-red-800 hover:text-red-300 disabled:opacity-50">
                Clear all
              </button>
            )}
          </div>
        )}
        {adding && canEdit && (
          <AddRegionForm
            busy={busy}
            loadedBlocks={loadedBlocks}
            onAdd={async (region) => { if (await save({ ...map, regions: [...map.regions, region] })) setAdding(false) }}
          />
        )}
        {error && <p role="alert" className="text-red-400">{error}</p>}
        {map.regions.length > 0 && (
          <>
            <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
              <input type="checkbox" checked={showNames} onChange={(e) => onShowNames(e.target.checked)} />
              Show register names in code
            </label>
            <input
              type="text" value={filter} onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter regions and registers"
              aria-label="Filter regions and registers"
              className="w-full rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
          </>
        )}
        {scan.truncated && (
          <p className="text-amber-300">Showing the first {scan.refs.length.toLocaleString()} references. Narrow the map to see the rest.</p>
        )}
      </div>

      <ul className="min-h-0 flex-1 divide-y divide-zinc-800/70 overflow-y-auto">
        {visible.map((r) => {
          const refs = refsByRegion.get(r.name) ?? []
          const isOpen = open === r.name
          return (
            <li key={r.name}>
              <div className="flex items-start gap-2 px-2 py-1.5">
                <button type="button" onClick={() => setOpen(isOpen ? null : r.name)} aria-expanded={isOpen}
                  className="min-w-0 flex-1 text-left hover:text-zinc-50">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate font-mono text-zinc-100">{r.name}</span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wide text-zinc-500">{KIND_LABEL[r.kind]}</span>
                    <span className={`ml-auto shrink-0 tabular-nums ${refs.length ? 'text-amber-300' : 'text-zinc-600'}`}>
                      {refs.length} {refs.length === 1 ? 'ref' : 'refs'}
                    </span>
                  </span>
                  <span className="block font-mono text-[10px] text-zinc-500">{rangeOf(r)} · {fmtSize(r.size)} · {r.perms}</span>
                </button>
                {canEdit && (
                  <button type="button" disabled={busy} title={`Remove ${r.name}`} aria-label={`Remove region ${r.name}`}
                    onClick={() => void save({ ...map, regions: map.regions.filter((x) => x.name !== r.name) })}
                    className="shrink-0 rounded px-1 text-zinc-600 hover:text-red-300 disabled:opacity-50">
                    ×
                  </button>
                )}
              </div>
              {isOpen && <RegionRefs region={r} refs={refs} onSelect={onSelect} />}
            </li>
          )
        })}
        {map.regions.length > 0 && visible.length === 0 && (
          <li className="p-3 text-zinc-500">No region or register matches that filter.</li>
        )}
      </ul>
    </div>
  )
}

function RegionRefs({ region, refs, onSelect }: {
  region: MemoryRegion
  refs: MemoryRef[]
  onSelect: Props['onSelect']
}) {
  // Group by label (register), busiest first.
  const groups = useMemo(() => {
    const m = new Map<string, MemoryRef[]>()
    for (const r of refs) {
      const list = m.get(r.label)
      if (list) list.push(r)
      else m.set(r.label, [r])
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [refs])

  let budget = MAX_REF_ROWS
  return (
    <div className="border-t border-zinc-800/70 bg-zinc-900/40 px-2 py-2">
      {region.description && <p className="mb-1.5 text-zinc-400">{region.description}</p>}
      <p className="mb-1.5 text-zinc-500">
        {region.registers.length} registers defined, {groups.filter(([label]) => label.includes('.')).length} referenced.
      </p>
      {groups.length === 0 && <p className="text-zinc-500">Nothing in the decompiled code touches this range.</p>}
      {groups.map(([label, list]) => {
        if (budget <= 0) return null
        const shown = list.slice(0, budget)
        budget -= shown.length
        const reg = region.registers.find((g) => `${region.name}.${g.name}` === label)
        return (
          <div key={label} className="mb-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-amber-200">{label}</span>
              <span className="text-zinc-500">{list.length}</span>
            </div>
            {reg?.description && <p className="text-[11px] text-zinc-500">{reg.description}</p>}
            <ul>
              {shown.map((ref, i) => (
                <li key={i}>
                  <button type="button" onClick={() => onSelect(ref.fn, { pseudoLine: ref.line })}
                    title={`${ref.fn}, line ${ref.line}`}
                    className="block w-full truncate rounded px-1 py-0.5 text-left font-mono text-[11px] text-zinc-300 hover:bg-zinc-800">
                    <span className="text-zinc-500">{ref.fn}:{ref.line}</span>{' '}
                    {ref.text}
                    {ref.constant && <span className="ml-1 text-zinc-600" title="A bare constant: may be a number rather than an address">(constant)</span>}
                  </button>
                </li>
              ))}
            </ul>
            {shown.length < list.length && <p className="px-1 text-zinc-600">and {list.length - shown.length} more</p>}
          </div>
        )
      })}
    </div>
  )
}

function AddRegionForm({ busy, loadedBlocks, onAdd }: {
  busy: boolean
  loadedBlocks: ReadonlyArray<LoadedBlock>
  onAdd: (r: MemoryRegion) => void
}) {
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  const [size, setSize] = useState('')
  const [kind, setKind] = useState<RegionKind>('peripheral')
  const [problem, setProblem] = useState<string | null>(null)

  const startAddr = parseAddr(start)
  const sizeBytes = parseSize(size)
  // Informational only: Ghidra would refuse a block on top of loaded bytes,
  // and references there already resolve to real data.
  const clash = useMemo(() => {
    if (startAddr === null || sizeBytes === null) return null
    const end = startAddr + BigInt(sizeBytes)
    for (const b of loadedBlocks) {
      const bs = parseAddr(b.start), be = parseAddr(b.end)
      if (bs !== null && be !== null && startAddr <= be && bs < end) return b.name
    }
    return null
  }, [startAddr, sizeBytes, loadedBlocks])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (startAddr === null) { setProblem('Start must be a hex address, for example 0x40000000.'); return }
    if (sizeBytes === null || sizeBytes < 1 || sizeBytes > LIMITS.maxRegionSize) {
      setProblem('Size must be between 1 byte and 4 GiB, for example 0x400 or 64K.'); return
    }
    if (!name.trim()) { setProblem('Give the region a name.'); return }
    setProblem(null)
    onAdd({
      name: toIdent(name), start: '0x' + startAddr.toString(16), size: sizeBytes, kind,
      perms: kind === 'rom' ? 'r-x' : 'rw-', description: null, registers: [],
    })
  }

  const field = 'w-full rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none'
  return (
    <form onSubmit={submit} className="space-y-1.5 rounded border border-zinc-800 p-2">
      <label className="block">
        <span className="text-zinc-400">Name</span>
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="GPIOA" maxLength={LIMITS.maxName} />
      </label>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="block">
          <span className="text-zinc-400">Start address</span>
          <input className={`${field} font-mono`} value={start} onChange={(e) => setStart(e.target.value)} placeholder="0x40010800" />
        </label>
        <label className="block">
          <span className="text-zinc-400">Size</span>
          <input className={`${field} font-mono`} value={size} onChange={(e) => setSize(e.target.value)} placeholder="0x400" />
        </label>
      </div>
      <label className="block">
        <span className="text-zinc-400">Kind</span>
        <select className={field} value={kind} onChange={(e) => setKind(e.target.value as RegionKind)}>
          <option value="peripheral">Peripheral</option>
          <option value="ram">RAM</option>
          <option value="rom">ROM</option>
          <option value="other">Other</option>
        </select>
      </label>
      {clash && <p className="text-amber-300">This range overlaps {clash}, which the image already loads.</p>}
      {problem && <p role="alert" className="text-red-400">{problem}</p>}
      <button type="submit" disabled={busy}
        className="rounded border border-amber-600 bg-amber-950/40 px-2 py-1 font-medium text-amber-200 hover:bg-amber-900/40 disabled:opacity-50">
        {busy ? 'Saving…' : 'Add region'}
      </button>
    </form>
  )
}

type Pending = { file: string; svd: SvdImport; picked: Set<string>; keep: boolean }

/** Step two of an SVD import: choose peripherals, see the totals against the limits, confirm. */
function SvdPicker({ pending, existing, busy, error, onChange, onCancel, onImport }: {
  pending: Pending
  existing: MemoryMap
  busy: boolean
  error: string | null
  onChange: (p: Pending) => void
  onCancel: () => void
  onImport: (regions: MemoryRegion[]) => void
}) {
  const { svd, picked, keep } = pending
  const chosen = svd.peripherals.filter((p) => picked.has(p.name))
  // "Keep" carries over existing regions the import does not replace by name.
  const kept = keep ? existing.regions.filter((r) => !chosen.some((c) => c.name.toLowerCase() === r.name.toLowerCase())) : []
  const result = [...kept, ...chosen]
  const registers = result.reduce((n, r) => n + r.registers.length, 0)
  const problems = validateMemoryMap({ regions: result })
  const over = result.length > LIMITS.maxRegions || registers > LIMITS.maxRegistersTotal

  const toggle = (name: string) => {
    const next = new Set(picked)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    onChange({ ...pending, picked: next })
  }

  return (
    <div className="flex h-full flex-col text-xs">
      <div className="space-y-1.5 border-b border-zinc-800 p-2">
        <p className="text-zinc-200">
          <span className="font-medium">{svd.device}</span> · {svd.peripherals.length} peripherals in {pending.file}
        </p>
        <p className={over ? 'text-red-400' : 'text-zinc-400'}>
          Importing {chosen.length} peripherals, {registers.toLocaleString()} of {LIMITS.maxRegistersTotal.toLocaleString()} registers allowed
          {result.length > LIMITS.maxRegions ? `, ${result.length} of ${LIMITS.maxRegions} regions allowed` : ''}.
          {over ? ' Untick some peripherals.' : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="text-amber-400 hover:underline" onClick={() => onChange({ ...pending, picked: new Set(svd.peripherals.map((p) => p.name)) })}>Select all</button>
          <button type="button" className="text-amber-400 hover:underline" onClick={() => onChange({ ...pending, picked: new Set() })}>Select none</button>
        </div>
        {existing.regions.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
            <input type="checkbox" checked={keep} onChange={(e) => onChange({ ...pending, keep: e.target.checked })} />
            Keep my {existing.regions.length} existing regions (otherwise they are replaced)
          </label>
        )}
        {!over && problems.length > 0 && <p className="text-red-400">{problems.slice(0, 3).join(' ')}</p>}
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <div className="flex gap-1.5">
          <button type="button" disabled={busy || over || problems.length > 0 || chosen.length === 0} onClick={() => onImport(result)}
            className="rounded border border-amber-600 bg-amber-950/40 px-2 py-1 font-medium text-amber-200 hover:bg-amber-900/40 disabled:opacity-50">
            {busy ? 'Importing…' : `Import ${chosen.length} peripherals`}
          </button>
          <button type="button" disabled={busy} onClick={onCancel}
            className="rounded border border-zinc-700 px-2 py-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50">
            Cancel
          </button>
        </div>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-1">
        {svd.peripherals.map((p) => (
          <li key={p.name}>
            <label className="flex cursor-pointer items-baseline gap-2 rounded px-1 py-0.5 hover:bg-zinc-900">
              <input type="checkbox" checked={picked.has(p.name)} onChange={() => toggle(p.name)} />
              <span className="font-mono text-zinc-100">{p.name}</span>
              <span className="font-mono text-[10px] text-zinc-500">{p.start}</span>
              <span className="ml-auto shrink-0 text-zinc-500">{p.registers.length} regs</span>
            </label>
          </li>
        ))}
        {svd.notes.length > 0 && (
          <li className="mt-2 border-t border-zinc-800 px-1 pt-2 text-zinc-500">
            <p className="mb-1 text-zinc-400">Adjusted while reading the file:</p>
            {svd.notes.map((n, i) => <p key={i}>{n}</p>)}
          </li>
        )}
      </ul>
    </div>
  )
}
