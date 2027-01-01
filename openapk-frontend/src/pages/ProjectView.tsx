import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from '../api/client'
import { Camera, Crop, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { canEdit } from '@shared/api/collaborators'
import { ProjectChatPanel } from '@shared/components/dm/ProjectChatPanel'
import { REPORT_CHANGED_EVENT } from '@shared/api/reportEvents'
import { ProjectRoleProvider, useCanEdit } from '@shared/components/ProjectRoleContext'
import { HighlightsPanel } from '@shared/components/HighlightsPanel'
import { AddHighlightModal } from '@shared/components/AddHighlightModal'
import { mediaKeyFromUrl } from '@shared/api/highlights'
import { useCredentialModels } from '@shared/components/ModelSelect'
import { AuthenticatedImg } from '../components/AuthenticatedImg'
import { AskPanel } from '../components/AskPanel'
import { estimateCost } from '../lib/llmCost'
import { CodeView, type LineJump } from '../components/workbench/CodeView'
import { FileTree, type FileNode } from '../components/workbench/FileTree'
import { PanelRail } from '../components/workbench/PanelRail'
import { PANEL_TITLES, type RightTab } from '../components/workbench/panels'
import { usePane } from '../components/workbench/usePane'
import { WorkbenchBar, type Mode, type Project } from '../components/workbench/WorkbenchBar'
import { ReportEditor } from './Report'
import { Crypto } from '../components/Crypto'
import { Gallery } from '../components/Gallery'
import { Renames } from '../components/Renames'
import { RenameJavaSymbol } from '../components/RenameJavaSymbol'
import { sourceRenamer, type RenameEntry } from '@shared/api/sourceRenames'
import { ScreenshotModal } from '../components/ScreenshotModal'
import { captureScreen } from '../components/captureScreen'
import { Search } from '../components/Search'
import { Symbols, type SymbolDecl, type SymbolQuery } from '../components/Symbols'
import { extractClickedSymbol } from '../components/clickWord'
import { CallChain, type CallChainStart } from '../components/CallChain'
import { Network } from '../components/Network'
import { DbSchemas } from '../components/DbSchemas'
import { EntryPoints } from '../components/EntryPoints'
import { NativeViewer } from '../components/Native'
import { NativeBridge } from '../components/NativeBridge'
import { StringTools } from '@shared/components/StringTools'
import {
  gzipUncompressedSize,
  loadLocalTree,
  searchLocalTree,
  LOCAL_TREE_MAX_BYTES,
  type LocalTree,
  type SourceBundle,
} from '../lib/localTree'

// =========================================================================
// Types
// =========================================================================

type FileContent = {
  path: string
  size: number
  truncated: boolean
  encoding: 'utf-8' | 'binary'
  content: string
}

type Provider =
  | 'ANTHROPIC' | 'OPENAI' | 'GEMINI' | 'DEEPSEEK'
  | 'QWEN' | 'KIMI' | 'OPENAI_COMPAT' | 'BEDROCK'

type Credential = { id: string; provider: Provider; label: string }

type Hotspot = { path: string; severity: string; reason: string }
type Ioc = { type: string; value: string; occurrences: number }
type AnalysisResponse = {
  mode: Mode
  summary: string
  hotspots: Hotspot[]
  iocs: Ioc[]
  nextSteps: string[]
  rawModelOutput: string
  model: string
  inputTokens: number
  outputTokens: number
}

type ShotState = null | { mode: 'pick' } | { mode: 'capture'; blob: Blob }

/** Panels that call the user's AI provider. */
const AI_TABS: ReadonlySet<RightTab> = new Set<RightTab>(['analysis', 'ask', 'renames', 'crypto', 'callchain'])

/** Words a double-click selects for copying, never for renaming. */
const JAVA_WORDS = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends '
  + 'final finally float for goto if implements import instanceof int interface long native new null package private '
  + 'protected public return short static strictfp super switch synchronized this throw throws transient true false try '
  + 'void volatile while String Object Override').split(' '))

/** Server errors arrive as "409 Conflict: {json}"; show the sentence inside. */
function errorText(e: unknown): string {
  return (e as Error).message
}

/** The name last clicked in the code, offered for rename and lookup in the status line. */
type PickedWord = { path: string; shown: string; qualifyingClass?: string }

/**
 * True when the selected file is a native library JADX dumped under
 * resources/lib/<abi>/. Centralized so the file viewer and any future
 * native-aware UI agree on the same detection.
 */
function isNativeLib(path: string): boolean {
  return path.endsWith('.so') && path.startsWith('resources/lib/')
}

// =========================================================================
// Top-level page
// =========================================================================

export function ProjectView() {
  const { id } = useParams<{ id: string }>()
  const api = useApi()

  const [project, setProject] = useState<Project | null>(null)
  const [tree, setTree] = useState<FileNode | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  // Open tab paths in display order. The leftmost is the oldest; clicking a
  // file in the tree appends to the right. selected is always either null
  // (nothing open) or a member of openTabs.
  const [openTabs, setOpenTabs] = useState<string[]>([])
  const [content, setContent] = useState<FileContent | null>(null)
  const [loadingContent, setLoadingContent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Set by callers that know which line they want (search results, hotspots).
  const [jump, setJump] = useState<LineJump | null>(null)
  // True while Search has a non-empty query — we hide the file tree to give
  // the sidebar real estate to the results panel.
  const [searchActive, setSearchActive] = useState(false)
  // Set by Cmd/Ctrl-click or right-click on an identifier in the code viewer.
  // While non-null, the sidebar shows the Symbols panel (defs + usages) and
  // the file tree is hidden.
  const [symbolQuery, setSymbolQuery] = useState<SymbolQuery | null>(null)
  // Bumped each time the user requests a new call chain so the CallChain
  // component re-fires the build effect even for the same file:line.
  const [chainStart, setChainStart] = useState<CallChainStart | null>(null)

  // AI settings shared across analysis + ask
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [mode, setMode] = useState<Mode>('MALWARE')
  const [credentialId, setCredentialId] = useState<string | null>(null)
  const [model, setModel] = useState<string>('')
  // Live model list for the selected credential — replaces the old hardcoded
  // MODELS_BY_PROVIDER map; drives the model picker in RightPanel.
  const { models: dynamicModels } = useCredentialModels(credentialId)

  // Analysis
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeElapsed, setAnalyzeElapsed] = useState(0)
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null)

  // Right panel
  const left = usePane({ key: 'openapk.filesWidth', side: 'left', initial: 260, min: 180, max: 560, openFrom: 900 })
  const right = usePane({ key: 'openapk.panelWidth', side: 'right', initial: 400, min: 300, max: 900, openFrom: 1200 })
  const [activeTab, setActiveTab] = useState<RightTab>('analysis')
  const { setOpen: setRightOpen } = right
  const showTab = useCallback((tab: RightTab) => {
    setActiveTab(tab)
    setRightOpen(true)
  }, [setRightOpen])

  // Screenshot capture / gallery
  const [shot, setShot] = useState<ShotState>(null)
  const [galleryKey, setGalleryKey] = useState(0)
  const [captureErr, setCaptureErr] = useState<string | null>(null)
  // After a screenshot saves, offer to pin it to the Highlights board.
  const [highlightPrompt, setHighlightPrompt] = useState<string | null>(null)
  const [highlightsKey, setHighlightsKey] = useState(0)

  // AI rename suggestions
  const [renamesKey, setRenamesKey] = useState(0)
  const [suggesting, setSuggesting] = useState(false)
  const [renameMsg, setRenameMsg] = useState<string | null>(null)

  // In-memory cache of previously-viewed file contents so re-clicking a file
  // you've already opened is instant (no network round-trip). useRef so the
  // map survives re-renders without triggering them. Cleared on rename
  // mutations (file content is rewritten on-read with current renames) and
  // when the project id changes.
  const fileCache = useRef<Map<string, FileContent>>(new Map())
  useEffect(() => {
    fileCache.current.clear()
  }, [id])

  // Client-side source tree: the whole decompiled tree downloaded once from
  // S3 (via /source-bundle) and held in memory, so file opens and search
  // never hit the backend. 'off' = server-side fallback (endpoint 404'd,
  // tree too big, or download failed). Renames are applied at read time from
  // the renamer, refreshed whenever a rename mutation clears the cache.
  const localTree = useRef<LocalTree | null>(null)
  const renamer = useRef(sourceRenamer([]))
  const [localStatus, setLocalStatus] = useState<'off' | 'loading' | 'ready'>('off')
  const [localProgress, setLocalProgress] = useState(0)

  const refreshAppliedRenames = useCallback(async () => {
    if (!id || !localTree.current) return
    try {
      const all = await api<RenameEntry[]>(`/api/projects/${id}/renames`)
      renamer.current = sourceRenamer(all)
    } catch { /* keep the previous map — next mutation retries */ }
  }, [api, id])

  const clearFileCache = useCallback(() => {
    fileCache.current.clear()
    // Local mode derives content from raw source + rename map, so the map
    // must track the mutation that just invalidated the cache.
    void refreshAppliedRenames()
  }, [refreshAppliedRenames])

  useEffect(() => {
    if (!id || !project || project.status !== 'READY') return
    let cancelled = false
    void (async () => {
      try {
        const bundle = await api<SourceBundle>(`/api/projects/${id}/source-bundle`)
        // Exact uncompressed size from the gzip trailer (4-byte ranged GET);
        // fall back to a conservative ratio estimate if Range is unsupported.
        const uncompressed = (await gzipUncompressedSize(bundle.url)) ?? bundle.compressedBytes * 5
        if (cancelled || uncompressed > LOCAL_TREE_MAX_BYTES) return
        setLocalStatus('loading')
        const treeData = await loadLocalTree(bundle, frac => { if (!cancelled) setLocalProgress(frac) })
        // Read the renames last: the download can take a while, and names
        // changed during it must not be lost when local mode takes over.
        const renames = await api<RenameEntry[]>(`/api/projects/${id}/renames`)
        if (cancelled) return
        localTree.current = treeData
        renamer.current = sourceRenamer(renames)
        setLocalStatus('ready')
      } catch {
        // 404 (fs backend / no tarball) or download failure — server-side
        // endpoints keep working exactly as before.
        if (!cancelled) setLocalStatus('off')
      }
    })()
    return () => {
      cancelled = true
      localTree.current = null
      setLocalStatus('off')
      setLocalProgress(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id, project?.status])

  /**
   * Persist mode to the project + flip local state in lockstep so the next
   * /analyze call uses the new mode AND the Report tab picks up the matching
   * section template the next time it's opened. Optimistic — local state
   * flips before the PATCH lands.
   */
  const changeAnalysisMode = useCallback(async (next: Mode) => {
    if (!id) return
    const previous = mode
    setMode(next)
    setProject(p => (p ? { ...p, analysisMode: next } : p))
    try {
      await api(`/api/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ analysisMode: next }),
      })
    } catch (e) {
      setMode(previous)
      setProject(p => (p ? { ...p, analysisMode: previous } : p))
      setError(errorText(e))
    }
  }, [api, id, mode])

  /** Derive a FileContent from the in-browser tree, or null if not local. */
  const readLocal = useCallback((path: string): FileContent | null => {
    const lt = localTree.current
    if (!lt) return null
    const raw = lt.text.get(path)
    if (raw !== undefined) {
      return {
        path,
        size: raw.length,
        truncated: false,
        encoding: 'utf-8',
        content: renamer.current.apply(path, raw),
      }
    }
    const binSize = lt.binary.get(path)
    if (binSize !== undefined) {
      return { path, size: binSize, truncated: false, encoding: 'binary', content: '' }
    }
    return null // not in the tarball snapshot — fall back to the server
  }, [])

  // Only the latest open or refetch may fill the viewer: a slow earlier file
  // must not land under a newer tab.
  const contentRequest = useRef(0)

  const refetchOpenFile = useCallback(async () => {
    if (!id || !selected) return
    const request = ++contentRequest.current
    try {
      // Bypass + bust the cache entry so a fresh read picks up rename
      // changes (server rewrites content on-read; local mode re-applies the
      // just-refreshed rename map over the raw source).
      fileCache.current.delete(selected)
      if (localTree.current) await refreshAppliedRenames()
      const local = readLocal(selected)
      const data = local ?? await api<FileContent>(
        `/api/projects/${id}/file?path=${encodeURIComponent(selected)}`,
      )
      if (request !== contentRequest.current) return
      fileCache.current.set(selected, data)
      setContent(data)
      setLoadingContent(false)
    } catch (e) {
      setError(errorText(e))
    }
  }, [api, id, selected, readLocal, refreshAppliedRenames])

  async function suggestRenames() {
    if (!id || !selected || !credentialId || !content) return
    const lineCount = content.content.split('\n').length
    if (lineCount > 1500) {
      const chunks = Math.ceil((lineCount - 100) / 1100)
      if (!confirm(
        `This file is ${lineCount} lines — the backend will split it into ~${chunks} chunks (one AI call each). Continue?`,
      )) return
    }
    setSuggesting(true)
    setRenameMsg(null)
    setError(null)
    try {
      const r = await api<{ suggestions: unknown[]; chunks: number; inputTokens: number; outputTokens: number; model: string }>(
        `/api/projects/${id}/renames/suggest`,
        {
          method: 'POST',
          body: JSON.stringify({ filePath: selected, credentialId, model: model || undefined }),
        },
      )
      setRenameMsg(`${r.suggestions.length} suggestion${r.suggestions.length === 1 ? '' : 's'} from ${r.chunks} chunk${r.chunks === 1 ? '' : 's'} (in ${r.inputTokens.toLocaleString()} · out ${r.outputTokens.toLocaleString()}).`)
      setRenamesKey(k => k + 1)
      showTab('renames')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSuggesting(false)
    }
  }

  async function startCapture() {
    setCaptureErr(null)
    try {
      const blob = await captureScreen()
      if (blob) setShot({ mode: 'capture', blob })
    } catch (e) {
      setCaptureErr((e as Error).message)
    }
  }

  function onScreenshotSaved(url: string) {
    setShot(null)
    setGalleryKey(k => k + 1)
    showTab('gallery')
    const key = mediaKeyFromUrl(url)
    if (key) setHighlightPrompt(key)
  }
  useEffect(() => {
    if (!id) return
    let cancelled = false
    Promise.all([
      api<Project>(`/api/projects/${id}`),
      api<FileNode>(`/api/projects/${id}/files`).catch(() => null),
      api<Credential[]>('/api/credentials').catch(() => [] as Credential[]),
      // Rehydrate the last /analyze result so the Analysis tab survives a
      // refresh. Returns null when nothing's cached yet — leaves the tab
      // in its empty "Run analysis" state.
      api<AnalysisResponse | null>(`/api/projects/${id}/analysis`).catch(() => null),
    ])
      .then(([p, t, creds, cachedAnalysis]) => {
        if (cancelled) return
        setProject(p)
        // Seed the AnalysisTab mode dropdown from the project's persisted
        // mode so a refresh doesn't snap it back to MALWARE.
        if (p?.analysisMode) setMode(p.analysisMode)
        if (t) setTree(t)
        if (cachedAnalysis) setAnalysis(cachedAnalysis)
        const usable = creds ?? []
        setCredentials(usable)
        if (usable.length > 0 && !credentialId) {
          setCredentialId(usable[0].id)
          setModel('') // backend default; the dynamic list drives the picker
        }
      })
      .catch(e => { if (!cancelled) setError(errorText(e)) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id])

  const openFile = useCallback(async (path: string, line?: number) => {
    if (!id) return
    const request = ++contentRequest.current
    setSelected(path)
    setOpenTabs(prev => (prev.includes(path) ? prev : [...prev, path]))
    setJump(line ? { path, line } : null)
    const cached = fileCache.current.get(path)
    if (cached) {
      // Cache hit — render immediately, no flicker through the loading state.
      setContent(cached)
      setLoadingContent(false)
      return
    }
    // Local fast path — content is derived in-browser, no network at all.
    const local = readLocal(path)
    if (local) {
      fileCache.current.set(path, local)
      setContent(local)
      setLoadingContent(false)
      return
    }
    setLoadingContent(true)
    setContent(null)
    try {
      const data = await api<FileContent>(
        `/api/projects/${id}/file?path=${encodeURIComponent(path)}`,
      )
      fileCache.current.set(path, data)
      if (request === contentRequest.current) setContent(data)
    } catch (e) {
      if (request === contentRequest.current) setError(errorText(e))
    } finally {
      if (request === contentRequest.current) setLoadingContent(false)
    }
  }, [api, id, readLocal])

  // Close a tab and pick a sensible neighbor to activate. Prefers the tab to
  // the right (matches VS Code); falls back to the left, then null if it was
  // the last open tab.
  const closeTab = useCallback((path: string) => {
    const idx = openTabs.indexOf(path)
    if (idx === -1) return
    const next = openTabs.filter(t => t !== path)
    setOpenTabs(next)
    if (selected !== path) return
    const neighbor = next[idx] ?? next[idx - 1]
    if (neighbor) {
      void openFile(neighbor)
    } else {
      contentRequest.current++
      setSelected(null)
      setContent(null)
      setLoadingContent(false)
    }
  }, [openFile, openTabs, selected])

  // Persist openTabs + selected per-project so a refresh keeps the user's
  // workspace. Keyed by projectId; one entry per project.
  const tabsStorageKey = id ? `openapk.tabs.${id}` : null
  // Restore on mount once we know the project id.
  useEffect(() => {
    if (!tabsStorageKey) return
    try {
      const raw = window.localStorage.getItem(tabsStorageKey)
      if (!raw) return
      const parsed = JSON.parse(raw) as { tabs?: string[]; active?: string | null }
      const tabs = Array.isArray(parsed.tabs) ? parsed.tabs.filter(t => typeof t === 'string') : []
      setOpenTabs(tabs)
      if (parsed.active && tabs.includes(parsed.active)) {
        void openFile(parsed.active)
      }
    } catch {
      // ignore corrupted slot — start fresh
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabsStorageKey])
  // Save whenever the workspace changes.
  useEffect(() => {
    if (!tabsStorageKey) return
    try {
      if (openTabs.length === 0) {
        window.localStorage.removeItem(tabsStorageKey)
      } else {
        window.localStorage.setItem(tabsStorageKey, JSON.stringify({ tabs: openTabs, active: selected }))
      }
    } catch {
      // quota / sandbox — silently drop
    }
  }, [tabsStorageKey, openTabs, selected])

  /**
   * Fired by Cmd/Ctrl-click on an identifier in the code viewer. Sets the
   * sidebar symbol query (so defs + usages render) and — when exactly one
   * declaration matches — auto-jumps the viewer to it. Multiple matches
   * are left to the user to pick from the sidebar list.
   */
  const goToDefinition = useCallback(async (q: SymbolQuery) => {
    if (!id) return
    setSymbolQuery(q)
    try {
      // Default to user-code only — mirrors the Symbols panel's default. The
      // Symbols panel re-issues this fetch with the user's includeSdks toggle.
      const params = new URLSearchParams({ name: q.name, includeSdks: 'false' })
      const defs = await api<SymbolDecl[]>(
        `/api/projects/${id}/symbols/definition?${params.toString()}`,
      )
      if (defs.length === 1) {
        const d = defs[0]
        void openFile(d.file, d.line)
      }
    } catch {
      // The Symbols panel issues the same fetch and will surface the error.
    }
  }, [api, id, openFile])

  // The native viewer has its own click handling; Java lookups don't apply there.
  const isJavaView = !!selected && !isNativeLib(selected)
  const [picked, setPicked] = useState<PickedWord | null>(null)
  const [renaming, setRenaming] = useState<PickedWord | null>(null)
  const word = picked && picked.path === selected ? picked : null
  const mayRename = canEdit(project?.role)
  const canRenameWord = mayRename && !!word && !JAVA_WORDS.has(word.shown)
  const closeRename = useCallback(() => setRenaming(null), [])

  const wordAt = useCallback((e: React.MouseEvent): PickedWord | null => {
    const sym = isJavaView ? extractClickedSymbol(e.nativeEvent) : null
    return sym && selected ? { path: selected, shown: sym.word, qualifyingClass: sym.qualifyingClass } : null
  }, [isJavaView, selected])

  const queryFor = (w: PickedWord): SymbolQuery => ({ name: w.shown, qualifyingClass: w.qualifyingClass, inFile: w.path })
  const { setOpen: setLeftOpen } = left

  const goToWord = useCallback((w: PickedWord) => {
    setLeftOpen(true)
    void goToDefinition(queryFor(w))
  }, [goToDefinition, setLeftOpen])

  const showUsages = useCallback((w: PickedWord) => {
    setLeftOpen(true)
    setSymbolQuery(queryFor(w))
  }, [setLeftOpen])

  const handleViewerClick = useCallback((e: React.MouseEvent) => {
    const w = wordAt(e)
    setPicked(w)
    if (!w || !(e.metaKey || e.ctrlKey)) return
    e.preventDefault()
    goToWord(w)
  }, [goToWord, wordAt])

  // Renaming: double-click a name, or click it and press N (the JADX key),
  // or use the button in the status line.
  const handleViewerDoubleClick = useCallback((e: React.MouseEvent) => {
    const w = wordAt(e)
    if (mayRename && w && !JAVA_WORDS.has(w.shown)) setRenaming(w)
  }, [mayRename, wordAt])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.shiftKey) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'b') {
        e.preventDefault()
        setLeftOpen(!left.open)
        return
      }
      if (mod || key !== 'n' || !canRenameWord) return
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      e.preventDefault()
      setRenaming(word)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canRenameWord, left.open, setLeftOpen, word])

  const onRenameMutation = useCallback(() => {
    // Any file may show the changed name, so drop every cached one.
    setPicked(null)
    clearFileCache()
    setRenamesKey(k => k + 1)
    void refetchOpenFile()
  }, [clearFileCache, refetchOpenFile])

  const handleViewerContextMenu = useCallback((e: React.MouseEvent) => {
    const w = wordAt(e)
    if (!w) return
    e.preventDefault()
    setPicked(w)
    showUsages(w)
  }, [showUsages, wordAt])

  const searchLocal = useCallback(
    (q: string, opts: { caseSensitive: boolean; regex: boolean; includeSdks: boolean }) =>
      localTree.current ? searchLocalTree(localTree.current, q, opts, renamer.current) : Promise.resolve([]),
    [],
  )

  const startCallChain = useCallback((file: string, line: number) => {
    setChainStart({ file, line, nonce: Date.now() })
    showTab('callchain')
  }, [showTab])

  function onCredentialChange(newCredId: string) {
    setCredentialId(newCredId)
    // Reset to backend default; the picker re-fetches the new credential's models.
    setModel('')
  }

  async function runAnalysis() {
    if (!id || !credentialId) return
    setAnalyzing(true)
    setAnalyzeElapsed(0)
    setError(null)
    const started = Date.now()
    const tick = setInterval(() => setAnalyzeElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    try {
      const result = await api<AnalysisResponse>(`/api/projects/${id}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ mode, credentialId, model: model || undefined }),
      })
      setAnalysis(result)
    } catch (e) {
      setError(errorText(e))
    } finally {
      clearInterval(tick)
      setAnalyzing(false)
    }
  }

  function jumpToFileFromHotspot(path: string) {
    void openFile(path)
    // make sure they can see the code (panel stays open; tab can stay on analysis)
  }

  if (!id) return <p className="p-8">Missing project id.</p>

  const localSearch = localStatus === 'ready' ? searchLocal : undefined
  const modelOptions = dynamicModels.map(m => ({ id: m, label: m }))

  return (
    <ProjectRoleProvider role={project?.role ?? null}>
    <div className="workbench flex h-full flex-col overflow-hidden bg-zinc-950 text-zinc-200">
      <WorkbenchBar
        project={project}
        onPatch={async body => {
          try {
            setProject(await api<Project>(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(body) }))
          } catch (e) {
            setError(errorText(e))
          }
        }}
        onModeChange={changeAnalysisMode}
      />
      {error && <Notice tone="error" onDismiss={() => setError(null)}><ErrorMessage text={error} /></Notice>}
      {captureErr && <Notice tone="error" onDismiss={() => setCaptureErr(null)}>Screen capture failed: {captureErr}</Notice>}
      {renameMsg && <Notice onDismiss={() => setRenameMsg(null)}>{renameMsg}</Notice>}

      <div className="flex min-h-0 flex-1">
        {/* Left: search + (symbols | tree). Priority: search > symbols > tree.
            Hidden, not unmounted, so a search survives collapsing the pane. */}
        <aside
          aria-label="Files"
          className={`relative shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 ${left.open ? 'flex' : 'hidden'}`}
          style={{ width: left.width, maxWidth: '45vw' }}
        >
          <div className={`p-2 ${searchActive ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'shrink-0'}`}>
            <Search
              projectId={id}
              onOpen={(file, line) => void openFile(file, line)}
              onActiveChange={setSearchActive}
              localSearch={localSearch}
            />
          </div>
          {!searchActive && symbolQuery && (
            <div className="min-h-0 flex-1 overflow-auto border-t border-zinc-800 p-2">
              <Symbols
                projectId={id}
                query={symbolQuery}
                onOpen={(file, line) => void openFile(file, line)}
                onClose={() => setSymbolQuery(null)}
                onStartChain={startCallChain}
                onRename={mayRename ? (shown, path) => setRenaming({ path, shown }) : undefined}
              />
            </div>
          )}
          {/* Hidden rather than unmounted: folders stay as the user left them. */}
          <div className={`min-h-0 flex-1 overflow-auto border-t border-zinc-800 ${searchActive || symbolQuery ? 'hidden' : ''}`}>
            {tree
              ? <FileTree root={tree} selected={selected} onOpen={openFile} />
              : <p className="p-3 text-[13px] text-zinc-400">{project ? 'No files to show yet.' : 'Loading files…'}</p>}
          </div>
          <div {...left.handle} />
        </aside>

        {/* Center: code viewer */}
        <section className="flex min-w-0 flex-1 flex-col bg-zinc-950">
          <div className="flex h-9 shrink-0 items-stretch border-b border-zinc-800 bg-zinc-900 text-[13px]">
            <button
              onClick={() => left.setOpen(!left.open)}
              aria-expanded={left.open}
              title={`${left.open ? 'Hide' : 'Show'} files (Ctrl+B)`}
              aria-label={`${left.open ? 'Hide' : 'Show'} files`}
              className="wb-icon mx-1 self-center"
            >
              {left.open ? <PanelLeftClose size={16} aria-hidden /> : <PanelLeftOpen size={16} aria-hidden />}
            </button>
            <div className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
              {openTabs.map(path => {
                const active = path === selected
                return (
                  <div
                    key={path}
                    onAuxClick={e => { if (e.button === 1) { e.preventDefault(); closeTab(path) } }}
                    title={path}
                    className={`group flex shrink-0 items-center border-r border-zinc-800 ${active ? 'bg-zinc-950 text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'}`}
                  >
                    <button onClick={() => void openFile(path)} aria-current={active || undefined} className="h-full max-w-[220px] truncate pl-3 pr-1">
                      {path.split('/').pop() || path}
                    </button>
                    <button
                      onClick={() => closeTab(path)}
                      aria-label={`Close ${path.split('/').pop()}`}
                      className={`mr-1.5 rounded-sm p-0.5 text-zinc-500 hover:bg-zinc-700 hover:text-zinc-50 focus-visible:opacity-100 ${active ? '' : 'opacity-0 group-hover:opacity-100'}`}
                    >
                      <X size={13} aria-hidden />
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="flex shrink-0 items-center gap-1 px-1.5">
              {isJavaView && mayRename && (
                <button
                  onClick={suggestRenames}
                  disabled={suggesting || !credentialId || !content || content.encoding === 'binary'}
                  title={!credentialId ? 'Add an API key in Settings first' : 'Ask AI for readable names in this file'}
                  className="wb-button"
                >
                  {suggesting ? 'Finding names…' : 'Suggest names'}
                </button>
              )}
              <button onClick={startCapture} title="Capture part of the screen" aria-label="Capture part of the screen" className="wb-icon">
                <Crop size={15} aria-hidden />
              </button>
              <button onClick={() => setShot({ mode: 'pick' })} title="Add an image to the gallery" aria-label="Add an image to the gallery" className="wb-icon">
                <Camera size={15} aria-hidden />
              </button>
            </div>
          </div>

          <div
            className="min-h-0 flex-1 overflow-auto"
            onClick={handleViewerClick}
            onContextMenu={handleViewerContextMenu}
            onDoubleClick={handleViewerDoubleClick}
          >
            {/* Checked on `selected`, not `content`, so a .so opens its viewer
                at once instead of waiting to hear that the file is binary. */}
            {selected && isNativeLib(selected) ? (
              <NativeViewer projectId={id} libPath={selected} />
            ) : loadingContent ? (
              <p className="p-4 text-[13px] text-zinc-400">Loading {selected?.split('/').pop()}…</p>
            ) : content ? (
              content.encoding === 'binary' ? (
                <p className="p-4 text-[13px] text-zinc-400">
                  This is a binary file ({content.size.toLocaleString()} bytes), so there is no text to show.
                </p>
              ) : (
                <CodeView code={content.content} path={content.path} jump={jump} />
              )
            ) : (
              <EmptyViewer project={project} />
            )}
          </div>
        </section>

        {/* Right: collapsible AI panel */}
        <RightPanel
          pane={right}
          projectId={id}
          activeTab={activeTab}
          onTab={showTab}
          galleryKey={galleryKey}
          highlightsKey={highlightsKey}
          selectedFilePath={selected}
          renamesKey={renamesKey}
          onRenameMutation={onRenameMutation}
          onOpenFile={openFile}
          credentials={credentials}
          credentialId={credentialId}
          onCredentialChange={onCredentialChange}
          model={model}
          onModelChange={setModel}
          modelOptions={modelOptions}
          analysisProps={{
            mode, onMode: changeAnalysisMode,
            analyzing, analyzeElapsed, onRun: runAnalysis,
            analysis,
            onHotspotOpen: jumpToFileFromHotspot,
          }}
          askProps={{
            projectId: id,
            filePath: selected,
            credentialId,
            model,
            onArtifact: (kind) => {
              if (kind === 'highlight') setHighlightsKey(k => k + 1)
              if (kind === 'report_section') window.dispatchEvent(new Event(REPORT_CHANGED_EVENT))
            },
          }}
          chainStart={chainStart}
        />
        <PanelRail
          active={right.open ? activeTab : null}
          onPick={tab => { if (right.open && tab === activeTab) right.setOpen(false); else showTab(tab) }}
        />
      </div>

      <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-400">
        {word ? (
          <>
            <span className="max-w-[30ch] truncate font-mono text-zinc-100">{word.shown}</span>
            {canRenameWord && <button onClick={() => setRenaming(word)} className="wb-link" title="Double-click a name, or press N">Rename</button>}
            <button onClick={() => goToWord(word)} className="wb-link" title="Ctrl-click or Cmd-click a name">Definition</button>
            <button onClick={() => showUsages(word)} className="wb-link" title="Right-click a name">Usages</button>
          </>
        ) : content && isJavaView && (
          <span className="truncate">Click a name to {mayRename ? 'rename it or ' : ''}find where it is used</span>
        )}
        <span className="ml-auto truncate font-mono text-[11px]">{selected}</span>
        {content && isJavaView && (
          <span className="shrink-0 tabular-nums">
            {content.size.toLocaleString()} bytes{content.truncated && ', cut short'}
          </span>
        )}
        {localStatus !== 'off' && (
          <span className="shrink-0 tabular-nums" title="Source is held in this browser tab, so opening files and searching don't wait on the server">
            {localStatus === 'ready' ? 'Source loaded' : `Loading source ${Math.round(localProgress * 100)}%`}
          </span>
        )}
      </footer>

      {renaming && (
        <RenameJavaSymbol
          key={`${renaming.path}:${renaming.shown}`}
          projectId={id}
          path={renaming.path}
          shown={renaming.shown}
          onClose={closeRename}
          onChanged={onRenameMutation}
        />
      )}
      {shot && (
        <ScreenshotModal
          projectId={id}
          initialBlob={shot.mode === 'capture' ? shot.blob : undefined}
          cropFirst={shot.mode === 'capture'}
          onClose={() => setShot(null)}
          onInsert={onScreenshotSaved}
        />
      )}
      {highlightPrompt && (
        <AddHighlightModal
          projectId={id}
          mediaKey={highlightPrompt}
          defaultTarget={selected ? { type: 'FILE', ref: selected } : null}
          Img={AuthenticatedImg}
          onClose={() => setHighlightPrompt(null)}
          onCreated={() => {
            setHighlightPrompt(null)
            setHighlightsKey(k => k + 1)
            showTab('highlights')
          }}
        />
      )}
    </div>
    </ProjectRoleProvider>
  )
}

function Notice({ tone, onDismiss, children }: { tone?: 'error'; onDismiss: () => void; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex shrink-0 items-center gap-3 border-b px-3 py-1.5 text-[13px] ${
        tone === 'error' ? 'border-red-900 bg-red-950 text-red-200' : 'border-zinc-800 bg-zinc-900 text-zinc-300'
      }`}
    >
      <span className="min-w-0 flex-1 break-words">{children}</span>
      <button onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded-sm p-0.5 hover:bg-zinc-800"><X size={14} aria-hidden /></button>
    </div>
  )
}

function ErrorMessage({ text }: { text: string }) {
  const [before, after] = text.split('Settings → Usage')
  if (after === undefined) return text
  return <>{before}<Link to="/settings/usage" className="underline">Settings → Usage</Link>{after}</>
}

function EmptyViewer({ project }: { project: Project | null }) {
  if (!project) return null
  const text =
    project.status === 'FAILED' ? `Decompiling failed: ${project.errorMessage ?? 'no reason was recorded'}. Run openbin apk again to retry.`
    : project.status !== 'READY' ? 'This APK is still being processed. Reload the page in a minute.'
    : 'Open a file from the list, or start with Entry points on the right to see what the app exposes.'
  return <p className="max-w-[60ch] p-6 text-[13px] leading-relaxed text-zinc-400">{text}</p>
}

// =========================================================================
// Right panel
// =========================================================================

type AnalysisTabProps = {
  mode: Mode
  onMode: (m: Mode) => void
  analyzing: boolean
  analyzeElapsed: number
  onRun: () => void
  analysis: AnalysisResponse | null
  onHotspotOpen: (path: string) => void
  hasKey?: boolean
}

type AskTabProps = {
  projectId: string
  filePath: string | null
  credentialId: string | null
  model: string
  onArtifact?: (kind: 'highlight' | 'report_section' | 'script') => void
}

function RightPanel({
  pane, projectId, activeTab, onTab, galleryKey, highlightsKey, selectedFilePath, renamesKey, onRenameMutation, onOpenFile,
  credentials, credentialId, onCredentialChange,
  model, onModelChange, modelOptions,
  analysisProps, askProps, chainStart,
}: {
  pane: ReturnType<typeof usePane>
  projectId: string
  activeTab: RightTab
  onTab: (t: RightTab) => void
  galleryKey: number
  // Bumped when the screenshot flow pins a new highlight so a mounted board refetches.
  highlightsKey: number
  // Currently-open file — offered as the default FILE anchor when adding a highlight.
  selectedFilePath: string | null
  renamesKey: number
  onRenameMutation: () => void
  onOpenFile: (path: string, line?: number) => void
  credentials: Credential[]
  credentialId: string | null
  onCredentialChange: (id: string) => void
  model: string
  onModelChange: (m: string) => void
  modelOptions: { id: string; label: string }[]
  analysisProps: AnalysisTabProps
  askProps: AskTabProps
  chainStart: CallChainStart | null
}) {
  const callerCanEdit = useCanEdit()
  // A panel mounts the first time it is shown and then stays, keeping its
  // state. Several scan the whole project on load, so none starts unasked.
  const [visited, setVisited] = useState<ReadonlySet<RightTab>>(new Set())
  if (pane.open && !visited.has(activeTab)) setVisited(new Set(visited).add(activeTab))

  const noCreds = credentials.length === 0
  const field = 'mt-1 w-full rounded-sm border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-xs text-zinc-100'
  const show = (tab: RightTab, className = '') => `${className} ${activeTab === tab ? '' : 'hidden'}`

  return (
    <aside
      data-capture-hide
      aria-label={PANEL_TITLES[activeTab]}
      className={`relative shrink-0 flex-col border-l border-zinc-800 bg-zinc-900 ${pane.open ? 'flex' : 'hidden'}`}
      style={{ width: pane.width, maxWidth: '50vw' }}
    >
      <div {...pane.handle} />
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-zinc-800 pl-3 pr-1.5">
        <h2 className="text-[13px] font-semibold text-zinc-50">{PANEL_TITLES[activeTab]}</h2>
        <button onClick={() => pane.setOpen(false)} title="Close panel" aria-label="Close panel" className="wb-icon"><X size={15} aria-hidden /></button>
      </div>

      {/* Key and model only matter where a panel calls the model. */}
      {AI_TABS.has(activeTab) && (noCreds ? (
        <p className="shrink-0 border-b border-zinc-800 px-3 py-2 text-[13px] text-zinc-300">
          This needs an AI provider key. <Link to="/settings/api-keys" className="text-purple-300 underline">Add a key</Link>
        </p>
      ) : (
        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-zinc-800 px-3 py-2">
          <label className="text-xs text-zinc-400">
            API key
            <select value={credentialId ?? ''} onChange={e => onCredentialChange(e.target.value)} className={field}>
              {credentials.map(c => <option key={c.id} value={c.id}>{c.label} ({c.provider})</option>)}
            </select>
          </label>
          <label className="text-xs text-zinc-400">
            Model
            <select value={model} onChange={e => onModelChange(e.target.value)} className={field}>
              <option value="">Default</option>
              {modelOptions.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        </div>
      ))}

      <div className="min-h-0 flex-1 overflow-auto">
        {visited.has('analysis') && <div className={show('analysis')}>
          <AnalysisTab {...analysisProps} hasKey={!noCreds} />
        </div>}
        {visited.has('ask') && <div className={show('ask', 'h-full')}>
          <AskPanel {...askProps} onOpenPanel={onTab} />
        </div>}
        {visited.has('report') && <div className={show('report', 'p-3')}>
          <ReportEditor
            projectId={projectId}
            compact
            toolbarExtra={
              <Link
                to={`/projects/${projectId}/report`}
                target="_blank"
                rel="noopener noreferrer"
                title="Open report in a new tab"
                className="rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                ↗ Full tab
              </Link>
            }
          />
        </div>}
        {visited.has('gallery') && <div className={show('gallery')}>
          <Gallery projectId={projectId} refreshKey={galleryKey} />
        </div>}
        {visited.has('highlights') && <div className={show('highlights', 'h-full')}>
          <HighlightsPanel
            projectId={projectId}
            canEdit={callerCanEdit}
            Img={AuthenticatedImg}
            ScreenshotPicker={ScreenshotModal}
            refreshKey={highlightsKey}
            defaultTarget={selectedFilePath ? { type: 'FILE', ref: selectedFilePath } : null}
            onNavigate={(h) => { if (h.type === 'FILE' && h.targetRef) onOpenFile(h.targetRef) }}
          />
        </div>}
        {visited.has('renames') && <div className={show('renames')}>
          <Renames projectId={projectId} refreshKey={renamesKey} onMutation={onRenameMutation} />
        </div>}
        {visited.has('crypto') && <div className={show('crypto')}>
          <Crypto
            projectId={projectId}
            credentialId={credentialId}
            model={model}
            onOpenFile={onOpenFile}
          />
        </div>}
        {visited.has('callchain') && <div className={show('callchain')}>
          <CallChain
            projectId={projectId}
            start={chainStart}
            credentialId={credentialId}
            model={model}
            onOpenFile={(f, l) => onOpenFile(f, l)}
          />
        </div>}
        {visited.has('network') && <div className={show('network')}>
          <Network projectId={projectId} onOpenFile={(f, l) => onOpenFile(f, l)} />
        </div>}
        {visited.has('dbs') && <div className={show('dbs')}>
          <DbSchemas projectId={projectId} onOpenFile={(f, l) => onOpenFile(f, l)} />
        </div>}
        {visited.has('entrypoints') && <div className={show('entrypoints')}>
          <EntryPoints projectId={projectId} onOpenFile={(f, l) => onOpenFile(f, l)} />
        </div>}
        {visited.has('native') && <div className={show('native', 'h-full')}>
          <NativeBridge projectId={projectId} onOpenFile={(f, l) => onOpenFile(f, l)} />
        </div>}
        {visited.has('chat') && <div className={show('chat', 'h-full')}>
          {activeTab === 'chat' && <ProjectChatPanel projectId={projectId} accent="purple" />}
        </div>}
        {visited.has('tools') && <div className={show('tools', 'flex h-full flex-col')}>
          <StringTools />
        </div>}
      </div>
    </aside>
  )
}

// =========================================================================
// Analysis tab
// =========================================================================

function AnalysisTab({
  mode, onMode, analyzing, analyzeElapsed, onRun, analysis, onHotspotOpen, hasKey,
}: AnalysisTabProps) {
  const callerCanEdit = useCanEdit()
  return (
    <div className="space-y-5 p-3">
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs text-zinc-400">
          Look for
          <select
            value={mode}
            onChange={e => onMode(e.target.value as Mode)}
            disabled={!callerCanEdit}
            title={!callerCanEdit ? 'Viewer access — analysis mode is owner/editor-only.' : undefined}
            className="mt-1 h-7 w-full rounded-sm border border-zinc-700 bg-zinc-950 px-1.5 text-xs text-zinc-100 disabled:opacity-50"
          >
            <option value="MALWARE">Malware behaviour</option>
            <option value="VULN_RESEARCH">Vulnerabilities</option>
          </select>
        </label>
        <button
          onClick={onRun}
          disabled={!callerCanEdit || analyzing || !hasKey}
          title={!callerCanEdit ? 'Viewer access — running analysis is owner/editor-only.' : !hasKey ? 'Add an API key first' : undefined}
          className="h-7 shrink-0 rounded-sm bg-purple-600 px-3 text-xs font-medium text-white hover:bg-purple-500 disabled:opacity-50"
        >
          {analyzing ? `Analyzing… ${analyzeElapsed}s` : 'Run analysis'}
        </button>
      </div>

      {analysis && (
        <>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-zinc-100">Summary</h3>
              <span className="text-[10px] text-zinc-500">
                in {analysis.inputTokens.toLocaleString()} · out {analysis.outputTokens.toLocaleString()}
                {' '}{estimateCost(analysis.model, analysis.inputTokens, analysis.outputTokens)}
              </span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-300">{analysis.summary}</p>
          </div>

          {analysis.hotspots.length > 0 && (
            <div>
              <h3 className="text-[13px] font-semibold text-zinc-100">Hotspots</h3>
              <ul className="mt-1 divide-y divide-zinc-800">
                {analysis.hotspots.map((h, i) => (
                  <li key={i} className="py-2">
                    <div className="flex items-center gap-2">
                      <SeverityPill severity={h.severity} />
                      <button
                        onClick={() => onHotspotOpen(h.path)}
                        className="truncate text-left font-mono text-[11px] text-purple-300 hover:underline"
                        title={h.path}
                      >
                        {h.path}
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-zinc-300">{h.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.nextSteps.length > 0 && (
            <div>
              <h3 className="text-[13px] font-semibold text-zinc-100">Next steps</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-zinc-300">
                {analysis.nextSteps.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}

          {analysis.iocs.length > 0 && (
            <div>
              <h3 className="text-[13px] font-semibold text-zinc-100">
                IoCs ({analysis.iocs.length})
              </h3>
              <ul className="mt-1 max-h-64 overflow-auto">
                {analysis.iocs.map((ioc, i) => (
                  <li
                    key={i}
                    className="flex items-baseline gap-2 border-b border-zinc-800 py-1 font-mono text-[11px] last:border-b-0"
                  >
                    <span className="w-10 shrink-0 text-zinc-500">{ioc.type}</span>
                    <span className="flex-1 truncate text-zinc-200" title={ioc.value}>{ioc.value}</span>
                    <span className="text-zinc-600">×{ioc.occurrences}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SeverityPill({ severity }: { severity: string }) {
  const s = severity.toLowerCase()
  const styles = s === 'high' ? 'bg-red-950/60 text-red-300' :
                 s === 'low'  ? 'bg-zinc-800 text-zinc-300' :
                                'bg-amber-950/60 text-amber-300'
  return <span className={`rounded px-1.5 py-0.5 text-[9px] uppercase tracking-wide ${styles}`}>{severity}</span>
}

// Ask tab implementation lives in components/AskPanel.tsx — multi-session
// chat with history sidebar, per-file / shared mode toggle, and per-message
// markdown copy.
