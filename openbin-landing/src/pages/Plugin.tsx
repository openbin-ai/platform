import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Copy, TriangleAlert } from 'lucide-react'
import { AccessBadge, Notice, OfficialBadge, PluginIcon } from '../components/plugins'
import { usePageMeta } from '../lib/usePageMeta'
import { ACCESS, inOrder, platformNames, shortDate, usePublicApi, type PluginDetail } from '../lib/plugins'
import { links } from '../site'

export default function Plugin() {
  const { id = '' } = useParams()
  const [attempt, setAttempt] = useState(0)
  const result = usePublicApi<PluginDetail>(`/api/public/plugins/${encodeURIComponent(id)}`, attempt)
  const name = result.state === 'ok' ? result.data.name : id
  usePageMeta({
    title: `${name}: a plugin for BINNY | OpenBin`,
    description: result.state === 'ok' ? result.data.description : `${id}, a plugin for BINNY, the open source reverse-engineering agent.`,
    path: `/plugins/${id}`,
    noindex: result.state === 'missing' || result.state === 'gone',
  })

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-10">
      <Link to="/plugins" className="mb-8 inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-amber-300">
        <ArrowLeft aria-hidden className="h-4 w-4" /> All plugins
      </Link>
      {result.state === 'loading' && (
        <div role="status" aria-label="Loading plugin" className="h-96 rounded-xl border border-zinc-800 bg-zinc-950/85 motion-safe:animate-pulse" />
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
          <h1 className="break-words text-4xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-5xl">{p.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
            {p.official && <OfficialBadge />}
            <span>by <a href={`${links.app}/u/${p.author.id}`} className="text-zinc-200 underline-offset-4 hover:underline">{p.author.displayName}</a></span>
            <span>{p.downloads.toLocaleString('en-US')} {p.downloads === 1 ? 'download' : 'downloads'}</span>
          </p>
          <p className="mt-4 max-w-3xl break-words text-lg leading-relaxed text-zinc-200">{p.description}</p>
        </div>
      </header>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Install">
            {p.version ? <CopyCommand command={`binny plugin install ${p.id}`} /> : (
              <p className="text-base text-zinc-300">The author has withdrawn every version, so it can't be installed.</p>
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
            <ul className="list-disc space-y-2 pl-5 text-base leading-relaxed text-zinc-200 marker:text-zinc-500">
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
              <p className="text-base text-zinc-200"><span className="font-semibold text-zinc-50">{p.agent.name}</span> (@{p.agent.id})</p>
              <p className="mt-1 break-words text-base text-zinc-300">{p.agent.title}</p>
              <p className="mt-2 break-words text-base leading-relaxed text-zinc-300">{p.agent.blurb.charAt(0).toUpperCase() + p.agent.blurb.slice(1)}</p>
            </Panel>
          )}

          {p.readme && (
            <Panel title="README">
              {/* Shown as the text it is: markdown from a stranger is not worth a renderer here. */}
              <pre className="whitespace-pre-wrap break-words font-sans text-base leading-relaxed text-zinc-300">{p.readme}</pre>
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
                    <span className={`break-all font-mono text-sm ${v.yanked ? 'text-zinc-500 line-through' : 'text-zinc-50'}`}>{v.version}</span>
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
    <section className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold text-zinc-50">{title}</h2>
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

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard permission: the command is selectable text right here.
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-md border border-zinc-700 bg-black/60 py-1.5 pl-4 pr-1.5">
      <code className="min-w-0 flex-1 break-words font-mono text-sm text-amber-200">{command}</code>
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex shrink-0 items-center gap-1.5 rounded px-3 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  )
}

function size(bytes: number): string {
  return bytes < 1 << 20 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1 << 20)).toFixed(1)} MB`
}
