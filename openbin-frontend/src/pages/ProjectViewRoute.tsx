import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from '@shared/api/client'
import { ProjectView } from './ProjectView'
import { ScriptProjectView } from './ScriptProjectView'
import { BundleTabBar } from '../components/BundleTabBar'
import { SampleTabBar } from '../components/SampleTabBar'
import { WorkbenchBar } from '../components/WorkbenchBar'
import { SampleGuide } from '@shared/components/SampleGuide'

type ProjectDispatch = { kind: 'APK' | 'BIN' | 'SCRIPT'; bundleId: string | null; name: string; originalFilename: string; forkedFromId?: string | null }

/**
 * Top-level dispatch for {@code /projects/:id}. Loads the project's kind
 * once, then renders the kind-specific page. The legacy {@link ProjectView}
 * (binary RE workspace) is heavy and has its own internal data fetch, so
 * it stays as-is — we just gate entry to it.
 *
 * Why a separate dispatcher: a kind branch inside {@link ProjectView}
 * itself would have to live above ~140 hook calls (Rules of Hooks forbids
 * conditional early return after hooks), so the dispatcher pattern is
 * structurally cleaner than refactoring all of ProjectView.
 */
export function ProjectViewRoute() {
  const { id = '' } = useParams<{ id: string }>()
  const api = useApi()
  const [kind, setKind] = useState<'APK' | 'BIN' | 'SCRIPT' | null>(null)
  const [bundleId, setBundleId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [projectName, setProjectName] = useState('')
  const [forkedFromId, setForkedFromId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    // Reset bundle state on id change so navigating between siblings doesn't
    // briefly show the previous project's tab bar.
    setBundleId(null)
    setForkedFromId(null)
    void (async () => {
      try {
        const p = await api<ProjectDispatch>(`/api/projects/${id}`)
        if (!cancelled) {
          setKind(p.kind)
          setBundleId(p.bundleId)
          setName(p.originalFilename || p.name)
          setProjectName(p.name)
          setForkedFromId(p.forkedFromId ?? null)
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message)
      }
    })()
    return () => { cancelled = true }
  }, [api, id])

  if (error) {
    return (
      <>
        <WorkbenchBar title="Project" />
        <div className="mx-auto max-w-3xl px-6 py-8">
          <div className="rounded border border-red-900/60 bg-red-950/40 px-4 py-2 text-sm text-red-300">
            {error}
          </div>
        </div>
      </>
    )
  }
  if (kind === null) {
    return (
      <>
        <WorkbenchBar title="Loading…" />
        <div className="px-6 py-8 text-sm text-zinc-500">Loading project…</div>
      </>
    )
  }
  if (kind === 'SCRIPT') {
    return (
      <div className="flex h-full flex-col">
        <WorkbenchBar title={projectName} />
        <div className="min-h-0 flex-1"><ScriptProjectView /></div>
      </div>
    )
  }
  // Strips between the bar and the panes; each renders nothing when it does
  // not apply (no bundle, not a sample copy, no attached samples).
  return (
    <ProjectView
      name={projectName}
      strips={kind === 'BIN' && (
        <>
          {bundleId && <BundleTabBar bundleId={bundleId} currentProjectId={id} />}
          {/* "What to try": only on the user's copy of a sample project. */}
          <SampleGuide forkedFromId={forkedFromId} Link={Link} />
          {/* The primary tab is labelled with its file name: the project name
              is the project's, not this sample's. */}
          <SampleTabBar projectId={id} primaryLabel={name || 'primary'} />
        </>
      )}
    />
  )
}
