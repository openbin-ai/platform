import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { canEdit, isOwner, type ProjectRole } from '@shared/api/collaborators'
import { MembersBar } from '@shared/components/MembersBar'
import { NotificationsBell } from '@shared/components/NotificationsBell'
import { ProjectVisibilityToggle } from '@shared/components/ProjectVisibilityToggle'
import { ShareProjectModal } from '@shared/components/ShareProjectModal'
import { SiteMenu } from '@shared/components/SiteMenu'
import iconUrl from '../../assets/icon.png'

export type WorkflowStatus = 'NEW' | 'TRIAGING' | 'ANALYZING' | 'DRAFTING_REPORT' | 'PUBLISHED'
export type Mode = 'MALWARE' | 'VULN_RESEARCH'

export type Project = {
  id: string
  name: string
  originalFilename: string
  status: 'UPLOADED' | 'DECOMPILING' | 'READY' | 'FAILED'
  workflowStatus: WorkflowStatus
  analysisMode: Mode
  packageName: string | null
  errorMessage: string | null
  // Caller's effective access tier on this project. Null on pre-collab
  // backends or anonymous callers — treat null as OWNER for back-compat.
  role: ProjectRole | null
  // Non-null = project is publicly readable (owner toggle).
  publicReadAt?: string | null
  // Set when this project is a fork; drives "forked from" attribution.
  forkedFromId?: string | null
  forkCount?: number
}

const SETTABLE_WORKFLOWS: [WorkflowStatus, string][] = [
  ['NEW', 'New'], ['TRIAGING', 'Triaging'], ['ANALYZING', 'Analyzing'], ['DRAFTING_REPORT', 'Drafting report'],
]

/**
 * The only chrome above the code. Inside a project it stands in for the site
 * navbar (see Layout), so site links live in the menu at the right end.
 */
export function WorkbenchBar({ project, onPatch, onModeChange }: {
  project: Project | null
  onPatch: (body: Partial<{ name: string; workflowStatus: WorkflowStatus }>) => Promise<void>
  onModeChange: (mode: Mode) => void | Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const editable = canEdit(project?.role)
  const owner = isOwner(project?.role)
  const locked = project?.workflowStatus === 'PUBLISHED'

  function commitName() {
    const name = draft?.trim()
    setDraft(null)
    if (project && name && name !== project.name) void onPatch({ name })
  }

  return (
    <header className="relative z-30 flex h-11 shrink-0 items-center gap-2 border-b border-zinc-800 bg-zinc-950 pl-3 pr-2 text-[13px]">
      <Link to="/projects" className="flex shrink-0 items-center gap-2 text-zinc-400 hover:text-zinc-100">
        <img src={iconUrl} alt="" className="h-6 w-6" />
        <span className="hidden sm:inline">Projects</span>
      </Link>
      <span className="text-zinc-600" aria-hidden>/</span>

      {draft !== null ? (
        <input
          autoFocus
          value={draft}
          aria-label="Project name"
          onChange={e => setDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={e => {
            if (e.key === 'Enter') commitName()
            else if (e.key === 'Escape') setDraft(null)
          }}
          className="h-7 min-w-0 flex-1 rounded-sm border border-zinc-600 bg-zinc-900 px-2 font-semibold text-zinc-50"
        />
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h1
            className="truncate font-semibold text-zinc-50"
            title={project ? [project.name, project.name !== project.originalFilename && project.originalFilename].filter(Boolean).join('\n') : undefined}
          >
            {project?.name ?? 'Loading…'}
          </h1>
          {project && editable && (
            <button onClick={() => setDraft(project.name)} className="wb-icon" title="Rename project" aria-label="Rename project">
              <Pencil size={13} aria-hidden />
            </button>
          )}
          {project?.packageName && (
            <span className="hidden truncate font-mono text-xs text-zinc-500 xl:inline">{project.packageName}</span>
          )}
          {(project?.role === 'VIEWER' || project?.role === 'EDITOR') && (
            <span className="shrink-0 text-xs text-zinc-400" title={project.role === 'VIEWER' ? 'You have view-only access' : 'Shared with you: you can edit'}>
              {project.role === 'VIEWER' ? 'View only' : 'Editor'}
            </span>
          )}
          {project?.forkedFromId && (
            <Link to={`/projects/${project.forkedFromId}`} className="shrink-0 text-xs text-zinc-400 underline hover:text-zinc-100">
              Forked
            </Link>
          )}
        </div>
      )}

      {project && (
        <>
          <select
            value={project.analysisMode}
            onChange={e => void onModeChange(e.target.value as Mode)}
            disabled={!editable}
            aria-label="Analysis type"
            title={editable ? 'Sets the report template and what Analysis looks for' : 'View only'}
            className="wb-select hidden md:block"
          >
            <option value="MALWARE">Malware</option>
            <option value="VULN_RESEARCH">Vulnerability research</option>
          </select>
          <select
            value={project.workflowStatus}
            onChange={e => void onPatch({ workflowStatus: e.target.value as WorkflowStatus })}
            disabled={locked || !editable}
            aria-label="Status"
            title={locked ? 'Unpublish the report to change status' : editable ? 'Status' : 'View only'}
            className="wb-select hidden md:block"
          >
            {locked
              ? <option value="PUBLISHED">Published</option>
              : SETTABLE_WORKFLOWS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <MembersBar projectId={project.id} />
          {owner && (
            <>
              <ProjectVisibilityToggle projectId={project.id} initialPublicReadAt={project.publicReadAt ?? null} />
              <button type="button" onClick={() => setShareOpen(true)} className="wb-button" title="Invite people to this project">
                Share
              </button>
            </>
          )}
          <Link to={`/projects/${project.id}/report`} target="_blank" rel="noopener noreferrer" className="wb-button" title="Open the report in a new tab">
            Report
          </Link>
        </>
      )}
      <NotificationsBell accent="purple" />
      <SiteMenu links={SITE_LINKS} themeKey="openapk.theme" accent="purple" Link={Link} />

      {shareOpen && project && (
        <ShareProjectModal projectId={project.id} accent="purple" onClose={() => setShareOpen(false)} />
      )}
    </header>
  )
}

const SITE_LINKS: [string, string][] = [
  ['/dashboard', 'Dashboard'], ['/projects', 'Projects'], ['/community', 'Community'],
  ['/blog', 'Blog'], ['/docs', 'Docs'], ['/settings/profile', 'Settings'],
]
