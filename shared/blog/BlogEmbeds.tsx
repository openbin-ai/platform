import { useEffect, useState } from 'react'
import { useBlogHost } from './BlogContext'
import { useApi } from '@shared/api/client'
import { hashLookups, type Embed } from '@shared/api/embeds'
import type { CommunityReportDetail } from '@shared/api/community'

/**
 * Live cards for links pasted into blog posts (see shared/api/embeds.ts).
 * Every card falls back to the plain link when the target isn't publicly
 * readable, so a post never leaks or breaks on a private project.
 */
export function EmbedCard({ embed }: { embed: Embed }) {
  if (embed.kind === 'hash') return <HashChip sha256={embed.sha256} />
  if (embed.kind === 'project') return <ProjectCard id={embed.id} href={embed.href} />
  return <ReportCard id={embed.id} href={embed.href} />
}

type PublicProject = {
  id: string
  kind: 'APK' | 'BIN' | 'SCRIPT'
  name: string
  description: string | null
  sha256: string | null
  arch: string | null
  executableFormat: string | null
  packageName: string | null
}

type Load<T> = { state: 'loading' } | { state: 'ok'; data: T } | { state: 'gone' }

function useLoad<T>(path: string): Load<T> {
  const api = useApi()
  const [s, setS] = useState<Load<T>>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    setS({ state: 'loading' })
    api<T>(path)
      .then((data) => { if (alive) setS({ state: 'ok', data }) })
      .catch(() => { if (alive) setS({ state: 'gone' }) })
    return () => { alive = false }
  }, [api, path])
  return s
}

const cardCls = 'not-prose my-4 block rounded border border-zinc-800 bg-zinc-900/50 p-4 no-underline hover:border-zinc-600'

function Fallback({ href }: { href: string }) {
  return <p><a href={href} rel="noopener noreferrer">{href}</a></p>
}

function Skeleton() {
  return <div className={`${cardCls} h-[88px] animate-pulse`} aria-hidden="true" />
}

function ProjectCard({ id, href }: { id: string; href: string }) {
  const r = useLoad<PublicProject>(`/api/public/projects/${id}`)
  if (r.state === 'loading') return <Skeleton />
  if (r.state === 'gone') return <Fallback href={href} />
  const p = r.data
  const facts = [p.kind, p.executableFormat, p.arch, p.packageName].filter(Boolean)
  return (
    // The pasted href, not an in-app route: an APK project lives in the
    // OpenAPK app, a BIN one in OpenBin, and the author's link is right.
    <a href={href} className={cardCls}>
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-zinc-500">
        <span>Project</span>
        {facts.map((f) => <span key={f} className="rounded bg-zinc-800 px-1.5 py-0.5 normal-case tracking-normal text-zinc-300">{f}</span>)}
      </div>
      <p className="mt-1.5 text-base font-medium text-zinc-100">{p.name}</p>
      {p.description && <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{p.description}</p>}
      {p.sha256 && <p className="mt-2 truncate font-mono text-[11px] text-zinc-500">sha256 {p.sha256}</p>}
    </a>
  )
}

function ReportCard({ id, href }: { id: string; href: string }) {
  const { Link } = useBlogHost().router
  const r = useLoad<CommunityReportDetail>(`/api/community/reports/${id}`)
  if (r.state === 'loading') return <Skeleton />
  if (r.state === 'gone') return <Fallback href={href} />
  const d = r.data
  return (
    <Link to={`/community/reports/${d.reportId}`} className={cardCls}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-zinc-500">
        <span>Community report</span>
        {d.malwareType && <span className="rounded bg-red-950/60 px-1.5 py-0.5 normal-case tracking-normal text-red-300">{d.malwareType}</span>}
        <span className="normal-case tracking-normal">▲ {d.voteCount}</span>
      </div>
      <p className="mt-1.5 text-base font-medium text-zinc-100">{d.title}</p>
      <p className="mt-1 text-sm text-zinc-400">{d.projectName} · by {d.authorDisplayName}</p>
    </Link>
  )
}

function HashChip({ sha256 }: { sha256: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="not-prose my-3 flex flex-wrap items-center gap-2 rounded border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
      <span className="text-zinc-500">SHA-256</span>
      <code className="break-all font-mono text-zinc-200">{sha256}</code>
      <span className="ml-auto flex gap-2">
        <button type="button" className="text-zinc-400 hover:text-zinc-100"
          onClick={() => {
            void navigator.clipboard?.writeText(sha256).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }}>
          {copied ? 'Copied' : 'Copy'}
        </button>
        {hashLookups(sha256).map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline">{l.label}</a>
        ))}
      </span>
    </div>
  )
}
