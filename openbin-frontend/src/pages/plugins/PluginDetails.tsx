import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, TriangleAlert } from 'lucide-react'
import { usePageMeta } from '@shared/seo/usePageMeta'
import { ACCESS, inOrder, platformNames, pluginPath, shortDate, type PluginDetail } from '@shared/api/plugins'
import { AccessBadge, CopyText, Notice, OfficialBadge, PluginIcon } from './ui'
import { useLoad } from './useLoad'

/** One plugin's public page. */
export function PluginDetails() {
  const { id = '' } = useParams()
  const [attempt, setAttempt] = useState(0)
  const result = useLoad<PluginDetail>(pluginPath(id), attempt)
  usePageMeta(
    result.state === 'ok'
      ? { title: `${result.data.name}: a plugin for BINNY | OpenBin`, description: result.data.description, canonical: `/plugins/${id}` }
      : result.state === 'missing' || result.state === 'gone'
        ? { title: 'Plugin unavailable | OpenBin', noindex: true }
        : null,
  )

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link to="/plugins" className="mb-6 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-amber-300">
        <ArrowLeft aria-hidden className="h-4 w-4" /> All plugins
      </Link>
      {result.state === 'loading' && (
        <div role="status" aria-label="Loading plugin" className="h-96 rounded-lg border border-zinc-800 bg-zinc-900/40 motion-safe:animate-pulse" />
      )}
      {result.state === 'error' && (
        <Notice title="This plugin didn't load.">
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-amber-400 underline-offset-4 hover:underline">Try again</button>
        </Notice>
      )}
      {result.state === 'missing' && <Notice title={`There is no plugin called "${id}".`}>It may be waiting for review, or the address may be mistyped.</Notice>}
      {result.state === 'gone' && (
        <Notice title={`${id} was taken down.`}>
          {result.message && <p className="break-words">Reason: {result.message}</p>}
          <p className="mt-2">If you have it installed, remove it with <code className="font-mono text-amber-300">binny plugin remove {id}</code>.</p>
        </Notice>
      )}
      {result.state === 'ok' && <Detail p={result.data} />}
    </div>
  )
}

function Detail({ p }: { p: PluginDetail }) {
  const levels = inOrder(p.access)
  return (
    <>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <PluginIcon plugin={p} className="h-20 w-20" />
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold leading-tight text-zinc-100">{p.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
            {p.official && <OfficialBadge />}
            <span>by <Link to={`/u/${p.author.id}`} className="text-zinc-200 underline-offset-4 hover:underline">{p.author.displayName}</Link></span>
            <span>{p.downloads.toLocaleString('en-US')} {p.downloads === 1 ? 'download' : 'downloads'}</span>
          </p>
          <p className="mt-3 max-w-3xl break-words text-sm leading-relaxed text-zinc-200">{p.description}</p>
        </div>
      </header>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Install">
            {p.version ? <CopyText text={`binny plugin install ${p.id}`} /> : (
              <p className="text-sm text-zinc-300">The author has withdrawn every version, so it can't be installed.</p>
            )}
            <p className="mt-4 flex gap-3 text-sm leading-relaxed text-zinc-300">
              <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                A plugin is a program that runs on your computer with your access. We read each version before listing it, but that is
                not a guarantee. It stays off until you switch it on, so only do that if you trust its author.
              </span>
            </p>
          </Panel>

          <Panel title="What it says it will do">
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-200 marker:text-zinc-500">
              {p.permissions.map((s, i) => <li key={i} className="break-words">{s}</li>)}
            </ul>
            <p className="mt-4 text-sm text-zinc-400">These are the author's words. BINNY doesn't enforce them.</p>
          </Panel>

          <Panel title="Tools">
            <dl className="mb-5 space-y-1.5 text-sm text-zinc-300">
              {levels.map((a) => (
                <div key={a} className="flex items-baseline gap-2">
                  <dt><AccessBadge access={a} /></dt>
                  <dd>{ACCESS[a].meaning}</dd>
                </div>
              ))}
            </dl>
            <ul className="divide-y divide-zinc-800 border-t border-zinc-800">
              {p.tools.map((t) => (
                <li key={t.name} className="flex items-center justify-between gap-3 py-2">
                  <code className="min-w-0 break-all font-mono text-sm text-zinc-200">{t.name}</code>
                  <AccessBadge access={t.access} />
                </li>
              ))}
            </ul>
          </Panel>

          {p.agent && (
            <Panel title="New crew member">
              <p className="text-sm text-zinc-200"><span className="font-semibold text-zinc-100">{p.agent.name}</span> (@{p.agent.id})</p>
              <p className="mt-1 break-words text-sm text-zinc-300">{p.agent.title}</p>
              <p className="mt-2 break-words text-sm leading-relaxed text-zinc-300">{p.agent.blurb.charAt(0).toUpperCase() + p.agent.blurb.slice(1)}</p>
            </Panel>
          )}

          {p.readme && (
            <Panel title="README">
              {/* Shown as the text it is: markdown from a stranger is not worth a renderer here. */}
              <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-zinc-300">{p.readme}</pre>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Details">
            <dl className="space-y-4 text-sm">
              <Fact label="Runs on">{platformNames(p.platforms)}</Fact>
              {p.requires.length > 0 && <Fact label="Needs installed">{p.requires.join(', ')}</Fact>}
              {p.devices.length > 0 && <Fact label="Device">{[...new Set(p.devices.map((d) => d.name || d.usb))].join(', ')}</Fact>}
              <Fact label="Command it runs">
                <code className="break-all font-mono text-xs text-zinc-200">{[p.server.command, ...p.server.args].join(' ')}</code>
              </Fact>
              {p.license && <Fact label="License">{p.license}</Fact>}
              {p.homepage && (
                <Fact label="Homepage">
                  <a href={p.homepage} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all text-amber-400 underline-offset-4 hover:underline">{p.homepage}</a>
                </Fact>
              )}
              {p.keywords.length > 0 && (
                <Fact label="Keywords">
                  {p.keywords.map((k, i) => (
                    <span key={k}>{i > 0 && ', '}<Link to={`/plugins?q=${encodeURIComponent(k)}`} className="underline-offset-4 hover:text-amber-300 hover:underline">{k}</Link></span>
                  ))}
                </Fact>
              )}
            </dl>
          </Panel>

          <Panel title="Versions">
            <ul className="divide-y divide-zinc-800">
              {p.versions.map((v) => (
                <li key={v.version} className="py-3 first:pt-0 last:pb-0">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={`break-all font-mono text-sm ${v.yanked ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{v.version}</span>
                    <span className="text-xs text-zinc-400">{shortDate(v.publishedAt)} · {size(v.sizeBytes)}</span>
                  </p>
                  {v.yanked && <p className="mt-1 break-words text-sm text-red-300">Withdrawn{v.yankReason ? `: ${v.yankReason}` : ''}</p>}
                  {v.minBinny && <p className="mt-1 text-xs text-zinc-400">Needs BINNY {v.minBinny} or newer</p>}
                  <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-zinc-400">sha256 {v.sha256}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6">
      <h2 className="mb-4 text-base font-semibold text-zinc-100">{title}</h2>
      {children}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="mt-0.5 break-words text-zinc-200">{children}</dd>
    </div>
  )
}

function size(bytes: number): string {
  return bytes < 1 << 20 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1 << 20)).toFixed(1)} MB`
}
