import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TrySampleLink } from '@shared/components/TrySampleLink'
import { belongsToApp } from '@shared/api/siblingApps'
import { OtherAppProjectsNote } from '@shared/components/OtherAppProjectsNote'
import { ApiError, API_BASE, useApi } from '@shared/api/client'
import { canEdit, isOwner, type ProjectRole } from '@shared/api/collaborators'
import { useAuth } from 'react-oidc-context'
import { ScriptUploadCard } from '../components/ScriptUploadCard'
import { CombineProjectsModal } from '../components/CombineProjectsModal'
import type { BundleSummary } from '../api/bundles'
import { installScriptUrl } from '@shared/config/runtime'

/**
 * Upload progress state for the dropzone. {@code null} means no upload in
 * flight; otherwise we show live transfer percent. Tracked via XHR because
 * {@code fetch} has no upload-progress event.
 */
type UploadProgress = { sent: number; total: number; filename: string } | null

type DecompileStatus = 'UPLOADED' | 'DECOMPILING' | 'READY' | 'FAILED'
type WorkflowStatus = 'NEW' | 'TRIAGING' | 'ANALYZING' | 'DRAFTING_REPORT' | 'PUBLISHED'

type Project = {
  id: string
  kind: 'APK' | 'BIN' | 'SCRIPT'
  name: string
  description: string | null
  originalFilename: string
  sizeBytes: number
  sha256: string
  status: DecompileStatus
  workflowStatus: WorkflowStatus
  errorMessage: string | null
  arch: string | null
  executableFormat: string | null
  createdAt: string
  decompiledAt: string | null
  decompilePhase: string | null
  decompileStartedAt: string | null
  role: ProjectRole | null
  // Non-null = this project is a member of a bundle; hidden from the top-level
  // list (the bundle card stands in for it).
  bundleId: string | null
  // Non-null = publicly readable. A public project can be a combine PRIMARY
  // but can't be moved in as a sample (its page would 404 community links).
  publicReadAt: string | null
}

type ReportSummary = {
  id: string
  projectId: string
  title: string
  updatedAt: string
  publishedAt: string | null
}

type Tab = 'projects' | 'reports'

const ARCHES = ['auto', 'x86_64', 'x86', 'arm64-v8a', 'armeabi-v7a'] as const

const WORKFLOW_LABEL: Record<WorkflowStatus, string> = {
  NEW: 'New',
  TRIAGING: 'Triaging',
  ANALYZING: 'Analyzing',
  DRAFTING_REPORT: 'Drafting report',
  PUBLISHED: 'Published',
}

const WORKFLOW_PILL: Record<WorkflowStatus, string> = {
  NEW: 'bg-zinc-800 text-zinc-300',
  TRIAGING: 'bg-sky-950/60 text-sky-300',
  ANALYZING: 'bg-amber-950/60 text-amber-300',
  DRAFTING_REPORT: 'bg-violet-950/60 text-violet-300',
  PUBLISHED: 'bg-emerald-950/60 text-emerald-300',
}

// Ghidra-side pipeline. Coarser than APK's because the worker is a single
// blocking HTTP round-trip; BinaryDecompileService only emits ANALYZING
// before the call and EXTRACTING after. The elapsed-time counter is what
// actually carries the "still running" signal — phase changes are a bonus.
const DECOMPILE_PHASES: Array<{ key: string; label: string }> = [
  { key: 'ANALYZING', label: 'Analyzing with Ghidra' },
  { key: 'EXTRACTING', label: 'Extracting symbols' },
]

export function Projects() {
  const api = useApi()
  const auth = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [bundles, setBundles] = useState<BundleSummary[]>([])
  // Android projects on this account; they open in OpenAPK.
  const [elsewhere, setElsewhere] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [upload, setUpload] = useState<UploadProgress>(null)
  const [dragActive, setDragActive] = useState(false)
  const [arch, setArch] = useState<(typeof ARCHES)[number]>('auto')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<Tab>('projects')
  // Multi-select → "Combine into one project" (multi-sample). Only standalone
  // BIN projects the caller OWNS are selectable (moving deletes the source).
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [combineOpen, setCombineOpen] = useState(false)

  const refresh = useCallback(async () => {
    try {
      // Projects + bundles in parallel. Shared backend hands back APK / BIN /
      // SCRIPT; openbin renders BIN (native binaries via CLI) AND SCRIPT
      // (malicious NPM analyzer). APK is the openapk.ai surface and lives there.
      const [all, bs] = await Promise.all([
        api<Project[]>('/api/projects'),
        api<BundleSummary[]>('/api/bundles'),
      ])
      const mine = all.filter((p) => belongsToApp(p.kind, 'openbin'))
      setProjects(mine)
      setElsewhere(all.length - mine.length)
      setBundles(bs)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // The ScriptUploadCard lives a couple layers down. Rather than thread
  // a refresh prop through ProjectsTab, it dispatches a window event the
  // parent listens for. Same channel for the error string — keeps the
  // child stateless.
  useEffect(() => {
    const onRefresh = () => { void refresh() }
    const onError = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail
      if (detail) setError(detail)
    }
    window.addEventListener('openbin:projects:refresh', onRefresh)
    window.addEventListener('openbin:projects:error', onError as EventListener)
    return () => {
      window.removeEventListener('openbin:projects:refresh', onRefresh)
      window.removeEventListener('openbin:projects:error', onError as EventListener)
    }
  }, [refresh])

  // Poll while any project is still in flight so the UI flips to READY
  // without a manual refresh. 1s matches openapk — phase transitions feel
  // snappy this way.
  useEffect(() => {
    const anyPending = projects.some(
      (p) => p.status === 'UPLOADED' || p.status === 'DECOMPILING',
    )
    if (!anyPending) return
    const id = setInterval(() => { void refresh() }, 1000)
    return () => clearInterval(id)
  }, [projects, refresh])

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return
      const file = files[0]
      // No extension filter — BIN inputs (ELF/PE/Mach-O) don't share one.
      // The backend magic-byte sniffs and rejects unsupported formats.
      setError(null)
      setUpload({ sent: 0, total: file.size, filename: file.name })
      try {
        await uploadWithProgress(
          `${API_BASE}/api/projects`,
          file,
          auth.user?.access_token,
          'BIN',
          arch,
          (sent) => setUpload({ sent, total: file.size, filename: file.name }),
        )
        await refresh()
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setUpload(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    },
    [arch, auth.user?.access_token, refresh],
  )

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete project "${name}"? This removes the upload, decompile output, and analysis history.`)) return
    try {
      await api(`/api/projects/${id}`, { method: 'DELETE' })
      setProjects((prev) => prev.filter((p) => p.id !== id))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function patchProject(
    id: string,
    body: Partial<{ name: string; workflowStatus: WorkflowStatus }>,
  ) {
    try {
      const updated = await api<Project>(`/api/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
      setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Members of a bundle are represented by their bundle card, not as their own
  // top-level row — so the standalone list is projects with no bundle.
  const standalone = projects.filter((p) => !p.bundleId)
  const topLevelCount = bundles.length + standalone.length

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selectedProjects = standalone.filter((p) => selected.has(p.id))

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">OpenBin Projects</h1>
        <p className="mt-1 text-zinc-400">
          Native binaries (via CLI) and NPM packages (uploaded here).
        </p>
      </div>

      {error && (
        <div className="rounded border border-red-900/60 bg-red-950/40 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex gap-1 border-b border-zinc-800">
        <TabBtn active={tab === 'projects'} onClick={() => setTab('projects')}>
          Projects ({topLevelCount})
        </TabBtn>
        <TabBtn active={tab === 'reports'} onClick={() => setTab('reports')}>
          Reports
        </TabBtn>
      </div>

      {combineOpen && selectedProjects.length >= 2 && (
        <CombineProjectsModal
          projects={selectedProjects}
          onClose={() => setCombineOpen(false)}
          onDone={() => {
            setSelected(new Set())
            void refresh()
          }}
        />
      )}

      {tab === 'projects' ? (
        <ProjectsTab
          projects={standalone}
          bundles={bundles}
          elsewhere={elsewhere}
          loading={loading}
          upload={upload}
          dragActive={dragActive}
          setDragActive={setDragActive}
          fileInputRef={fileInputRef}
          arch={arch}
          setArch={setArch}
          onFiles={handleFiles}
          onDelete={handleDelete}
          onPatch={patchProject}
          selected={selected}
          onToggleSelect={toggleSelect}
          onCombine={() => setCombineOpen(true)}
          onClearSelection={() => setSelected(new Set())}
        />
      ) : (
        <ReportsTab projects={projects} loading={loading} onError={setError} />
      )}
    </div>
  )
}

// =========================================================================
// Projects tab
// =========================================================================

function ProjectsTab({
  projects,
  bundles,
  elsewhere,
  loading,
  upload,
  dragActive,
  setDragActive,
  fileInputRef,
  arch,
  setArch,
  onFiles,
  onDelete,
  onPatch,
  selected,
  onToggleSelect,
  onCombine,
  onClearSelection,
}: {
  projects: Project[]
  bundles: BundleSummary[]
  elsewhere: number
  loading: boolean
  upload: UploadProgress
  dragActive: boolean
  setDragActive: (b: boolean) => void
  fileInputRef: React.RefObject<HTMLInputElement | null>
  arch: (typeof ARCHES)[number]
  setArch: (a: (typeof ARCHES)[number]) => void
  onFiles: (f: FileList | null) => void
  onDelete: (id: string, name: string) => void
  onPatch: (id: string, body: Partial<{ name: string; workflowStatus: WorkflowStatus }>) => void
  selected: Set<string>
  onToggleSelect: (id: string) => void
  onCombine: () => void
  onClearSelection: () => void
}) {
  const navigate = useNavigate()
  const openProject = useCallback((projectId: string) => navigate(`/projects/${projectId}`), [navigate])
  // Cloud decompile is sunset — the live upload state still flows in from
  // the parent so we can restore the dropzone in one revert. For now we
  // void-reference the setters so TS's unused-locals check stays happy
  // without having to thread the prop list back through the caller.
  void [setDragActive, setArch, fileInputRef, onFiles, upload, dragActive, arch]

  // Local refresh button for the SCRIPT path — the upload card needs a
  // way to bubble completion back up so the projects list re-fetches.
  // We piggyback on onPatch's host (which already triggers a refresh via
  // setProjects) but that path mutates a known id; for "list changed",
  // dispatch a generic refresh via the API again. Simpler: reload the
  // page via the same hook the parent already uses, exposed via a custom
  // event the parent listens for (avoids prop-drilling refresh).
  function notifyListChanged() {
    window.dispatchEvent(new CustomEvent('openbin:projects:refresh'))
  }

  return (
    <div className="space-y-6">
      {/* Two upload entry points side-by-side. Native binaries point at the
          CLI (Ghidra cloud is sunset); NPM packages are cheap to analyze
          in Lambda, so we accept them as web uploads. Both cards share the
          same vertical rhythm so neither feels "secondary." */}
      <div className="grid gap-4 md:grid-cols-2">
        <GhidraSunsetCard />
        <ScriptUploadCard
          onUploaded={notifyListChanged}
          onError={(msg) => window.dispatchEvent(new CustomEvent('openbin:projects:error', { detail: msg }))}
        />
      </div>

      {/* Multi-select action bar: appears once anything is checked. Combining
          moves every non-primary selection into the chosen primary as samples. */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-2 text-sm text-amber-200">
          <span className="flex-1">
            {selected.size} selected
            {selected.size < 2 && <span className="text-amber-200/60"> — select at least 2 to combine</span>}
          </span>
          <button
            onClick={onCombine}
            disabled={selected.size < 2}
            className="rounded bg-amber-600 px-3 py-1 text-xs font-medium text-zinc-950 hover:bg-amber-500 disabled:opacity-40"
          >
            Combine into one project
          </button>
          <button
            onClick={onClearSelection}
            className="rounded border border-amber-800/60 px-2 py-1 text-xs text-amber-200/80 hover:bg-amber-900/40"
          >
            Clear
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-zinc-500">Loading…</p>
      ) : projects.length === 0 && bundles.length === 0 ? (
        <p className="text-zinc-500">
          No projects yet. Upload one above.
          <TrySampleLink owned={projects} onOpen={openProject} className="text-amber-400 hover:underline disabled:opacity-60" />
        </p>
      ) : (
        <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-900/40">
          {/* Bundles first — one card per multi-binary sample. */}
          {bundles.map((b) => (
            <BundleRow key={b.id} bundle={b} />
          ))}
          {projects.map((p) => (
            <ProjectRow
              key={p.id}
              project={p}
              onDelete={onDelete}
              onPatch={onPatch}
              selected={selected.has(p.id)}
              onToggleSelect={onToggleSelect}
            />
          ))}
        </ul>
      )}
      {!loading && <OtherAppProjectsNote otherApp="openapk" count={elsewhere} linkClass="text-amber-400 hover:underline" />}
    </div>
  )
}

/**
 * A bundle as a single top-level list entry. Opens the repo-style overview at
 * /bundles/:id; member projects are hidden from the top level and reached
 * through the overview instead.
 */
function BundleRow({ bundle }: { bundle: BundleSummary }) {
  return (
    <li className="flex items-center gap-4 p-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span aria-hidden>🗂</span>
          <Link
            to={`/bundles/${bundle.id}`}
            className="truncate font-medium text-zinc-100 hover:text-amber-300"
          >
            {bundle.name}
          </Link>
          <span className="rounded bg-amber-950/50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-300">
            bundle
          </span>
        </div>
        <div className="mt-1 text-xs text-zinc-500">
          {bundle.fileCount} binar{bundle.fileCount === 1 ? 'y' : 'ies'}
          {' · added '}{new Date(bundle.createdAt).toLocaleString()}
        </div>
      </div>
      <Link
        to={`/bundles/${bundle.id}`}
        className="rounded border border-zinc-700 px-3 py-1 text-sm text-zinc-200 hover:bg-zinc-800"
      >
        Open
      </Link>
    </li>
  )
}

function ProjectRow({
  project,
  onDelete,
  onPatch,
  selected,
  onToggleSelect,
}: {
  project: Project
  onDelete: (id: string, name: string) => void
  onPatch: (id: string, body: Partial<{ name: string; workflowStatus: WorkflowStatus }>) => void
  selected: boolean
  onToggleSelect: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(project.name)
  // Combine eligibility: standalone READY BIN projects the caller owns
  // (combining deletes the moved sources, and delete is owner-only).
  const selectable = project.kind === 'BIN' && project.status === 'READY' && isOwner(project.role)

  function saveName() {
    const trimmed = draftName.trim()
    if (trimmed && trimmed !== project.name) onPatch(project.id, { name: trimmed })
    setEditing(false)
  }

  const linkActive = project.status === 'READY'
  // PUBLISHED is set by the publish endpoint, not via PATCH; the row locks
  // the workflow dropdown when in that state.
  const statusChoices: WorkflowStatus[] = ['NEW', 'TRIAGING', 'ANALYZING', 'DRAFTING_REPORT']
  const lockedAtPublished = project.workflowStatus === 'PUBLISHED'
  const callerCanEdit = canEdit(project.role)
  const callerIsOwner = isOwner(project.role)

  return (
    <li className="flex items-center gap-4 p-4">
      {selectable ? (
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(project.id)}
          title="Select to combine with other projects into one multi-sample project"
          className="size-3.5 shrink-0 accent-amber-500"
        />
      ) : (
        <span className="w-3.5 shrink-0" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {editing ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName()
                else if (e.key === 'Escape') { setDraftName(project.name); setEditing(false) }
              }}
              className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-zinc-100"
            />
          ) : (
            <Link
              to={`/projects/${project.id}/overview`}
              className={`truncate font-medium ${linkActive ? 'text-zinc-100 hover:text-purple-300' : 'text-zinc-300 hover:text-zinc-100'}`}
              title="Open the project overview"
            >
              {project.name}
            </Link>
          )}
          {!editing && callerCanEdit && (
            <button
              onClick={() => { setDraftName(project.name); setEditing(true) }}
              title="Rename"
              className="text-xs text-zinc-500 hover:text-zinc-200"
            >
              ✎
            </button>
          )}
          <WorkflowPill status={project.workflowStatus} />
          <DecompilePill status={project.status} />
        </div>
        <div className="mt-1 text-xs text-zinc-500">
          {project.kind === 'SCRIPT' ? (
            <>
              NPM tarball
              {' · '}
              {formatBytes(project.sizeBytes)}
              {' · added '}{new Date(project.createdAt).toLocaleString()}
            </>
          ) : (
            <>
              {project.executableFormat ?? '—'}
              {' · '}
              {project.arch ?? 'arch unknown'}
              {' · '}
              {formatBytes(project.sizeBytes)}
              {' · sha256 '}{project.sha256.substring(0, 12)}…
              {' · added '}{new Date(project.createdAt).toLocaleString()}
            </>
          )}
          {project.name !== project.originalFilename && (
            <>
              {' · '}<span className="font-mono">{project.originalFilename}</span>
            </>
          )}
        </div>
        {project.description && (
          <div className="mt-1 line-clamp-2 text-xs text-zinc-400">{project.description}</div>
        )}
        {project.errorMessage && (
          <div className="mt-1 text-xs text-red-400">Error: {project.errorMessage}</div>
        )}
        {(project.status === 'UPLOADED' || project.status === 'DECOMPILING') && (
          <DecompileProgress
            phase={project.decompilePhase}
            startedAt={project.decompileStartedAt}
          />
        )}
      </div>

      <select
        value={lockedAtPublished ? 'PUBLISHED' : project.workflowStatus}
        onChange={(e) => onPatch(project.id, { workflowStatus: e.target.value as WorkflowStatus })}
        disabled={lockedAtPublished || !callerCanEdit}
        title={
          !callerCanEdit ? 'Viewer access — workflow is read-only.'
          : lockedAtPublished ? 'Unpublish the report first'
          : 'Set workflow status'
        }
        className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 disabled:opacity-50"
      >
        {lockedAtPublished && <option value="PUBLISHED">Published (locked)</option>}
        {!lockedAtPublished &&
          statusChoices.map((s) => (
            <option key={s} value={s}>{WORKFLOW_LABEL[s]}</option>
          ))}
      </select>

      {callerIsOwner ? (
        <button
          className="rounded border border-red-900/60 px-3 py-1 text-sm text-red-300 hover:bg-red-950/40"
          onClick={() => onDelete(project.id, project.name)}
        >
          Delete
        </button>
      ) : (
        <span
          className="rounded border border-zinc-800 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-500"
          title={project.role === 'EDITOR' ? 'Shared with you as editor' : 'Shared with you as viewer'}
        >
          {project.role?.toLowerCase() ?? 'shared'}
        </span>
      )}
    </li>
  )
}

// =========================================================================
// Reports tab
// =========================================================================

function ReportsTab({
  projects,
  loading,
  onError,
}: {
  projects: Project[]
  loading: boolean
  onError: (msg: string | null) => void
}) {
  const api = useApi()
  const auth = useAuth()
  const [reports, setReports] = useState<Record<string, ReportSummary | 'missing' | 'loading'>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  // One report fetch per project. Small numbers in dev — can batch on the
  // backend later if it gets slow. 'missing' is the steady state for
  // projects that haven't had a report touched yet.
  useEffect(() => {
    let cancelled = false
    const initial: Record<string, 'loading'> = {}
    for (const p of projects) initial[p.id] = 'loading'
    setReports(initial)
    void Promise.all(
      projects.map(async (p) => {
        try {
          const r = await api<ReportSummary>(`/api/projects/${p.id}/report`)
          if (!cancelled) setReports((prev) => ({ ...prev, [p.id]: r }))
        } catch (e) {
          if (cancelled) return
          // 404 means no report yet; other errors get the same treatment
          // because there's nothing useful to show per-row beyond "missing".
          if (e instanceof ApiError && e.status === 404) {
            setReports((prev) => ({ ...prev, [p.id]: 'missing' }))
          } else {
            setReports((prev) => ({ ...prev, [p.id]: 'missing' }))
          }
        }
      }),
    )
    return () => { cancelled = true }
  }, [api, projects])

  async function publish(projectId: string) {
    setBusyId(projectId)
    onError(null)
    try {
      const updated = await api<ReportSummary>(`/api/projects/${projectId}/report/publish`, { method: 'POST' })
      setReports((prev) => ({ ...prev, [projectId]: updated }))
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function unpublish(projectId: string) {
    if (!confirm('Unpublish this report? Sections will become editable again.')) return
    setBusyId(projectId)
    onError(null)
    try {
      const updated = await api<ReportSummary>(`/api/projects/${projectId}/report/unpublish`, { method: 'POST' })
      setReports((prev) => ({ ...prev, [projectId]: updated }))
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function download(projectId: string, name: string) {
    const token = auth.user?.access_token
    const resp = await fetch(`${API_BASE}/api/projects/${projectId}/report/export.md`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!resp.ok) {
      onError(`Download failed: ${resp.status} ${resp.statusText}`)
      return
    }
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slugify(name)}.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  if (loading) return <p className="text-zinc-500">Loading…</p>
  if (projects.length === 0) {
    return <p className="text-zinc-500">No projects yet. Add one in the Projects tab.</p>
  }

  return (
    <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-900/40">
      {projects.map((p) => {
        const r = reports[p.id]
        const published = r && typeof r !== 'string' && r.publishedAt
        return (
          <li key={p.id} className="flex items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Link
                  to={`/projects/${p.id}/report`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate font-medium text-zinc-100 hover:text-purple-300"
                >
                  {p.name}
                </Link>
                <WorkflowPill status={p.workflowStatus} />
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                {r === 'loading' ? 'Loading report…' :
                 r === 'missing' || !r ? 'No report yet.' :
                 published ? <>Published {new Date(r.publishedAt!).toLocaleString()}</> :
                 <>Draft · last saved {new Date(r.updatedAt).toLocaleString()}</>}
              </div>
            </div>
            <button
              onClick={() => download(p.id, p.name)}
              disabled={!r || r === 'loading'}
              className="rounded border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
            >
              Download .md
            </button>
            <a
              href={`/projects/${p.id}/report/print`}
              target="_blank"
              rel="noopener noreferrer"
              className={`rounded border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800 ${
                !r || r === 'loading' ? 'pointer-events-none opacity-40' : ''
              }`}
              title="Open print view in a new tab — Save as PDF from the browser print dialog"
            >
              🖨 PDF
            </a>
            {published ? (
              <button
                onClick={() => unpublish(p.id)}
                disabled={busyId === p.id}
                className="rounded border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                {busyId === p.id ? 'Unpublishing…' : 'Unpublish'}
              </button>
            ) : (
              <button
                onClick={() => publish(p.id)}
                disabled={busyId === p.id || !r || r === 'loading' || r === 'missing'}
                className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
              >
                {busyId === p.id ? 'Publishing…' : 'Publish'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// =========================================================================
// Shared bits
// =========================================================================

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`border-b-2 px-4 py-2 text-sm transition-colors ${
        active ? 'border-purple-400 text-zinc-100' : 'border-transparent text-zinc-400 hover:text-zinc-200'
      }`}
    >
      {children}
    </button>
  )
}

function WorkflowPill({ status }: { status: WorkflowStatus }) {
  return (
    <span className={`rounded px-2 py-0.5 text-[10px] uppercase tracking-wide ${WORKFLOW_PILL[status]}`}>
      {WORKFLOW_LABEL[status]}
    </span>
  )
}

function DecompilePill({ status }: { status: DecompileStatus }) {
  // READY is the boring default — don't add a second pill once the work
  // is done. The link being live already signals "ready".
  if (status === 'READY') return null
  const styles: Record<DecompileStatus, string> = {
    UPLOADED: 'bg-zinc-800 text-zinc-300',
    DECOMPILING: 'bg-amber-950/60 text-amber-300',
    READY: 'bg-emerald-950/60 text-emerald-300',
    FAILED: 'bg-red-950/60 text-red-300',
  }
  return (
    <span className={`rounded px-2 py-0.5 text-[10px] uppercase tracking-wide ${styles[status]}`}>
      {status === 'DECOMPILING' ? 'decompiling…' : status.toLowerCase()}
    </span>
  )
}

/**
 * Compact "signs of life" indicator under in-flight projects: animated
 * indeterminate bar + locally-ticking elapsed timer + breadcrumb row of
 * pipeline phases. Polling updates the phase ~1s after each transition;
 * the elapsed counter ticks every second on its own so the row feels
 * alive between polls.
 *
 * BIN's pipeline only has two phases (ANALYZING then EXTRACTING) — the
 * worker call is opaque, so we don't pretend to know more than that.
 */
function DecompileProgress({
  phase,
  startedAt,
}: {
  phase: string | null
  startedAt: string | null
}) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const elapsedSec = startedAt
    ? Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000))
    : null
  const elapsedLabel = elapsedSec == null ? '' : formatElapsed(elapsedSec)

  // STARTING (or null) maps to -1 so no step yet checked off; an unknown
  // phase falls back to the first concrete phase so the user sees motion.
  const currentIdx = (() => {
    if (!phase || phase === 'STARTING') return -1
    const i = DECOMPILE_PHASES.findIndex((p) => p.key === phase)
    return i === -1 ? 0 : i
  })()
  const currentLabel = currentIdx === -1
    ? 'Queued — waiting for worker'
    : DECOMPILE_PHASES[currentIdx].label

  return (
    <div className="mt-2 space-y-1.5">
      <div className="h-1 overflow-hidden rounded bg-zinc-800/80">
        <div className="decompile-bar h-full w-1/3 bg-linear-to-r from-amber-500/40 via-amber-400 to-amber-500/40" />
      </div>
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-1.5 text-zinc-400">
          <span className="font-mono text-amber-300">{elapsedLabel}</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-200">{currentLabel}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          {DECOMPILE_PHASES.map((p, i) => {
            const done = currentIdx > i
            const active = currentIdx === i
            return (
              <span
                key={p.key}
                title={p.label}
                className={
                  done
                    ? 'text-emerald-400'
                    : active
                      ? 'text-amber-300'
                      : 'text-zinc-600'
                }
              >
                {done ? '✓' : active ? '→' : '·'} {p.label.split(' ')[0]}
              </span>
            )
          })}
        </div>
      </div>
      <style>{`
        @keyframes decompile-bar-slide {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(400%); }
        }
        .decompile-bar {
          animation: decompile-bar-slide 1.4s linear infinite;
        }
      `}</style>
    </div>
  )
}

function formatElapsed(totalSec: number): string {
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/**
 * XHR-based multipart upload with progress events. Used only by the
 * dropzone — fetch can't report upload progress, so we keep XHR here and
 * let the rest of the app stay on the shared fetch helper.
 *
 * Carries the BIN-specific {@code kind} + {@code arch} form fields the
 * backend reads in `ProjectService.upload` (magic-byte sniff still decides
 * the format; arch is just a hint forwarded to Ghidra).
 */
function uploadWithProgress(
  url: string,
  file: File,
  token: string | undefined,
  kind: 'BIN',
  arch: string,
  onProgress: (sent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(file.size) // ensure 100% lands even if no final progress event
        resolve()
      } else {
        reject(new ApiError(xhr.status, `${xhr.status} ${xhr.statusText}: ${xhr.responseText}`))
      }
    }
    xhr.onerror = () => reject(new Error('Network error during upload'))
    xhr.onabort = () => reject(new Error('Upload aborted'))
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    form.append('arch', arch)
    xhr.send(form)
  })
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'report'
}

/**
 * Sunset notice replacing the upload dropzone while
 * `openapk.ghidra.worker-disabled=true` is set on the backend. The CLI runs
 * Ghidra on the user's own machine and POSTs the result here, so existing
 * projects in the list below stay fully functional — only the cloud
 * spin-up-a-worker path is gone. Sponsorship inbound goes to
 * husam@openbin.ai.
 */
function GhidraSunsetCard() {
  const installCmd = `curl -fsSL ${installScriptUrl('install.sh')} | sh`
  return (
    <div className="overflow-hidden rounded-lg border border-amber-700/50 bg-linear-to-br from-amber-950/40 via-zinc-950/40 to-zinc-950/60 p-6 shadow-[0_8px_40px_rgba(251,191,36,0.08)]">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded border border-amber-600/60 bg-amber-900/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
          Cloud paused
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-zinc-50">
            Cloud Ghidra decompile is temporarily disabled
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-300">
            AWS compute for the Ghidra worker outpaced what a free open-source
            project can self-fund. We've moved the decompile to a local CLI
            you run on your own machine — your binary never leaves your laptop,
            only the resulting analysis JSON is uploaded.
          </p>
          <p className="mt-4 text-xs font-medium uppercase tracking-wider text-zinc-500">
            Install the CLI — one line, Linux &amp; macOS:
          </p>
          <pre className="mt-2 overflow-x-auto rounded border border-zinc-800 bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-amber-200">
{installCmd}
          </pre>
          <pre className="mt-2 overflow-x-auto rounded border border-zinc-800 bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
{`openbin login                   # one-time browser sign-in
openbin decompile firmware.elf  # decompiles locally, uploads the result —
                                # the project appears in the list below.`}
          </pre>
          <p className="mt-4 border-t border-amber-900/40 pt-3 text-xs text-zinc-400">
            Want to sponsor cloud Ghidra for the community?{' '}
            <a
              href="mailto:husam@openbin.ai"
              className="font-medium text-amber-300 underline-offset-4 hover:underline"
            >
              husam@openbin.ai
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
