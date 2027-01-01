import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from 'react-oidc-context'
import { useApi } from '../api/client'
import { Gravatar } from '@shared/components/Gravatar'
import { useDashboardFeed, type DashboardTab } from '@shared/api/dashboardFeed'
import iconUrl from '../assets/icon.png'
import { GettingStarted } from '@shared/components/GettingStarted'
import type { Project } from './Projects'
import { belongsToApp } from '@shared/api/siblingApps'

// Post-login dashboard. Three live sections:
//   1. Recent projects — top 5 of /api/projects, sorted client-side
//      newest-first so a fresh upload appears immediately.
//   2. This month's usage — /api/usage/summary; links to full Usage page.
//   3. Community highlights — top 3 published APK reports for cross-promo.
// Each section degrades independently: if one endpoint is down the others
// still render. Loading states are inline skeleton lines, no spinner-of-doom.

type UsageSummary = {
  todayTokens: number
  monthTokens: number
  dailyCap: number | null
  monthlyCap: number | null
  dailyResetsAt: string
  monthlyResetsAt: string
  totalCalls: number
  totalTokens: number
}

const WORKFLOW_LABEL: Record<string, string> = {
  NEW: 'New',
  TRIAGING: 'Triaging',
  ANALYZING: 'Analyzing',
  DRAFTING_REPORT: 'Drafting',
  PUBLISHED: 'Published',
}

const WORKFLOW_PILL: Record<string, string> = {
  NEW: 'border-zinc-700 bg-zinc-900 text-zinc-300',
  TRIAGING: 'border-amber-700 bg-amber-950/40 text-purple-300',
  ANALYZING: 'border-blue-700 bg-blue-950/40 text-blue-300',
  DRAFTING_REPORT: 'border-purple-700 bg-purple-950/40 text-purple-300',
  PUBLISHED: 'border-emerald-700 bg-emerald-950/40 text-emerald-300',
}

export function Home() {
  const auth = useAuth()
  const displayName =
    (auth.user?.profile?.name as string | undefined) ??
    (auth.user?.profile?.preferred_username as string | undefined) ??
    (auth.user?.profile?.email as string | undefined) ??
    'researcher'
  const firstName = displayName.split(/[\s@]/)[0]

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <BrandBanner firstName={firstName} />
      {/* First-run checklist: hides itself once the key and first project
          exist, or when dismissed. */}
      <GettingStarted app="openapk" Link={Link} accentButton="bg-purple-600 text-white hover:bg-purple-500" />
      {/* Community is the platform's value prop, not a "see also" — promote it
          to a full-width hero immediately under the welcome banner. The
          smaller CommunityCard at the bottom of the grid that used to live
          here is gone; redundancy was hiding the signal. */}
      <CommunityHero />
      <RecentProjects />
      <UsageCard />
    </div>
  )
}

function BrandBanner({ firstName }: { firstName: string }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <img src={iconUrl} alt="" className="h-12 w-12" />
        <h1 className="text-2xl font-semibold text-zinc-50">Welcome back, {firstName}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link to="/projects" className="rounded-sm bg-purple-600 px-4 py-2 font-medium text-white hover:bg-purple-500">Add an APK</Link>
        <Link to="/community" className="rounded-sm border border-zinc-700 px-4 py-2 font-medium text-zinc-100 hover:bg-zinc-800">Browse community</Link>
        <Link to="/settings/api-keys" className="rounded-sm px-4 py-2 text-zinc-300 hover:bg-zinc-800">API keys</Link>
      </div>
    </section>
  )
}

function RecentProjects() {
  const api = useApi()
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api<Project[]>('/api/projects')
      .then((rows) => {
        if (cancelled) return
        // Android projects only: native and script projects open in OpenBin.
        const sorted = rows.filter((p) => belongsToApp(p.kind, 'openapk'))
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        setProjects(sorted.slice(0, 5))
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => { cancelled = true }
  }, [api])

  return (
    <section className="border-t border-zinc-800 pt-6">
      <header className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-50">Recent projects</h2>
        <Link to="/projects" className="text-xs text-purple-300 hover:underline">All projects</Link>
      </header>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      {!error && projects === null && <SkeletonRows count={3} />}
      {!error && projects !== null && projects.length === 0 && (
        <p className="mt-4 text-sm text-zinc-400">
          No projects yet.{' '}
          <Link to="/projects" className="text-purple-300 hover:underline">Add your first APK</Link>.
        </p>
      )}
      {projects !== null && projects.length > 0 && (
        <ul className="mt-4 divide-y divide-zinc-800">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                to={`/projects/${p.id}`}
                className="flex items-center justify-between gap-3 py-3 transition hover:bg-zinc-900/60"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm text-zinc-100">{p.name}</div>
                  <div className="mt-0.5 truncate font-mono text-xs text-zinc-500">
                    {p.packageName ?? p.originalFilename}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-xs text-zinc-500">{formatRelative(p.createdAt)}</span>
                  <span
                    className={`shrink-0 rounded-sm border px-2 py-0.5 text-[10px] font-medium ${
                      WORKFLOW_PILL[p.workflowStatus] ?? WORKFLOW_PILL.NEW
                    }`}
                  >
                    {WORKFLOW_LABEL[p.workflowStatus] ?? p.workflowStatus}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function UsageCard() {
  const api = useApi()
  const [summary, setSummary] = useState<UsageSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api<UsageSummary>('/api/usage/summary')
      .then((s) => { if (!cancelled) setSummary(s) })
      .catch((e: Error) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [api])

  return (
    <section className="border-t border-zinc-800 pt-6">
      <header className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-50">This month</h2>
        <Link to="/settings/usage" className="text-xs text-purple-300 hover:underline">Details</Link>
      </header>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      {!error && summary === null && <SkeletonRows count={2} />}
      {summary && (
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-zinc-500">Tokens</dt>
            <dd className="mt-1 font-mono text-lg text-zinc-100">
              {formatNumber(summary.monthTokens)}
              {summary.monthlyCap !== null && (
                <span className="ml-1 text-xs text-zinc-500">/ {formatNumber(summary.monthlyCap)}</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Today</dt>
            <dd className="mt-1 font-mono text-lg text-zinc-100">
              {formatNumber(summary.todayTokens)}
              {summary.dailyCap !== null && (
                <span className="ml-1 text-xs text-zinc-500">/ {formatNumber(summary.dailyCap)}</span>
              )}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-zinc-500">Total LLM calls</dt>
            <dd className="mt-1 font-mono text-base text-zinc-300">{formatNumber(summary.totalCalls)}</dd>
          </div>
          {summary.monthlyCap !== null && summary.monthlyCap > 0 && (
            <div className="col-span-2">
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-purple-500"
                  style={{
                    width: `${Math.min(100, (summary.monthTokens / summary.monthlyCap) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </dl>
      )}
    </section>
  )
}

/**
 * Headline community section on the dashboard. It comes before the
 * project list because collaborative security
 * research IS the platform's value prop — this is the front door to it.
 */
function CommunityHero() {
  const auth = useAuth()
  // Latest first: "For you" only covers people the viewer follows, so opening
  // on it hid new work from everyone else.
  const [tab, setTab] = useState<DashboardTab>('latest')
  const { items, error } = useDashboardFeed('apk', tab)

  return (
    <section className="border-t border-zinc-800 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-zinc-50">
              Community research
            </h2>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Collaborative security research from the OpenBin community. Read
            published APK reports and blog posts, learn from other
            researchers' triage, and publish your own findings.
          </p>
        </div>
        <Link
          to="/community"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-100 hover:bg-zinc-800"
        >
          Browse community
        </Link>
      </div>

      {/* Tab toggle: For You vs Latest. Only renders for signed-in viewers
          since anonymous users have nobody to follow yet. */}
      {auth.isAuthenticated && (
        <div className="mt-5 inline-flex rounded-sm border border-zinc-800 bg-zinc-950/40 p-0.5 text-xs">
          <button
            onClick={() => setTab('latest')}
            className={`rounded-sm px-3 py-1 ${tab === 'latest' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            Latest
          </button>
          <button
            onClick={() => setTab('foryou')}
            className={`rounded-sm px-3 py-1 ${tab === 'foryou' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            For you
          </button>
        </div>
      )}

      {error && <p className="mt-5 text-sm text-red-400">{error}</p>}
      {!error && items === null && <SkeletonRows count={3} />}
      {!error && items !== null && items.length === 0 && (
        <div className="mt-5 rounded-sm border border-zinc-800 bg-zinc-950/40 px-4 py-6 text-center">
          {tab === 'foryou' ? (
            <p className="text-sm text-zinc-300">
              Your feed is empty.{' '}
              <button
                onClick={() => setTab('latest')}
                className="font-medium text-purple-300 underline-offset-4 hover:underline"
              >
                See the latest
              </button>{' '}
              and follow researchers whose work you want to see.
            </p>
          ) : (
            <p className="text-sm text-zinc-300">
              Nothing published yet —{' '}
              <Link to="/projects" className="font-medium text-purple-300 underline-offset-4 hover:underline">
                be the first to publish
              </Link>
              .
            </p>
          )}
        </div>
      )}
      {items !== null && items.length > 0 && (
        <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {items.map((item) => {
            const { report, post, at } = item
            const entry = item.type === 'report' ? item.report : item.post
            return (
            <li key={report?.reportId ?? post?.id}>
              <Link
                to={report ? `/community/reports/${report.reportId}` : `/blog/${post?.slug}`}
                className="block h-full rounded-sm border border-zinc-800 bg-zinc-950/60 p-3 transition hover:border-zinc-600 hover:bg-zinc-900"
              >
                <div className="flex items-start gap-2.5">
                  <Gravatar emailMd5={entry.authorEmailMd5} size={28} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-sm font-medium text-zinc-100">{entry.title}</div>
                    <div className="mt-1 truncate text-xs text-zinc-500">
                      {entry.authorDisplayName} · {formatRelative(at)}
                    </div>
                    {(post || report?.malwareType) && (
                      <div className={`mt-1.5 inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${post ? 'border-zinc-700 bg-zinc-900 text-zinc-300' : 'border-purple-700/60 bg-purple-950/40 text-purple-300'}`}>
                        {post ? 'blog post' : report?.malwareType}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function SkeletonRows({ count }: { count: number }) {
  return (
    <ul className="mt-4 space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className="h-8 animate-pulse rounded-sm bg-zinc-800/60" />
      ))}
    </ul>
  )
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US')
}

// Loosely-relative timestamps for the dashboard. Anything older than a week
// falls back to a calendar date — the dashboard surfaces *recent* activity,
// so "32 days ago" is less useful than "May 12".
function formatRelative(iso: string): string {
  const then = new Date(iso).getTime()
  const now = Date.now()
  const diff = Math.max(0, now - then)
  const s = Math.floor(diff / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
