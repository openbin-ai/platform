import { useEffect, useState } from 'react'
import { ArrowRight, Check, Copy, Plug } from 'lucide-react'
import { pluginListPath, PLUGIN_AGENT_PROMPT, PLUGIN_DOCS, type PluginPage, type PluginSummary } from '../../../shared/api/plugins'
import { API_BASE, links } from '../site'
import { SectionHeading } from './ui'

const SHOWN = 6

/** Plugins on the BINNY page: the most downloaded ones, and how to build your own. The full store is in the app. */
export function PluginsSection() {
  const [items, setItems] = useState<PluginSummary[]>([])
  useEffect(() => {
    const ctl = new AbortController()
    fetch(API_BASE + pluginListPath({ size: SHOWN }), { signal: ctl.signal })
      .then(async (r) => { if (r.ok) setItems(((await r.json()) as PluginPage).items) })
      .catch(() => { /* The section reads fine without the list. */ })
    return () => ctl.abort()
  }, [])

  return (
    <section id="plugins" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
      <SectionHeading
        label="Plugins"
        title="Give BINNY new hands."
        intro="A plugin teaches BINNY to use something it has no built-in support for, such as a radio or a debug probe. They are free, and anyone can publish one."
      />
      {items.length > 0 && (
        <ul className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <li key={p.id} className="relative flex items-start gap-4 rounded-lg border border-zinc-800 bg-zinc-950/80 p-5 transition focus-within:border-amber-400 hover:border-zinc-600">
              <Icon p={p} />
              <div className="min-w-0">
                <h3 className="break-words text-lg font-semibold leading-snug text-zinc-50">
                  <a href={`${links.plugins}/${p.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">{p.name}</a>
                </h3>
                <p className="truncate text-sm text-zinc-400">by {p.official ? 'OpenBin' : p.author.displayName}</p>
                <p className="mt-2 line-clamp-3 break-words text-base leading-relaxed text-zinc-300">{p.description}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-6 sm:p-8">
        <h3 className="text-xl font-semibold text-zinc-50">Build one with your coding agent</h3>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-zinc-300">
          Paste this into Claude Code, Codex, Cursor or any agent that can edit files and run commands. It asks what you want,
          writes the plugin from a working example, and tests it.
        </p>
        <div className="mt-5 max-w-3xl"><CopyText text={PLUGIN_AGENT_PROMPT} /></div>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href={links.plugins} className="inline-flex items-center gap-2 rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-amber-300">
            Open the plugin store <ArrowRight aria-hidden className="h-4 w-4" />
          </a>
          <a href={PLUGIN_DOCS} target="_blank" rel="noopener noreferrer" className="text-base font-medium text-amber-400 underline-offset-4 hover:underline">Plugin reference</a>
        </div>
      </div>
    </section>
  )
}

/** The plugin's own icon, or a plug when it has none (or it fails to load). */
function Icon({ p }: { p: PluginSummary }) {
  const [failed, setFailed] = useState(false)
  const box = 'h-12 w-12 shrink-0 rounded-lg border border-zinc-800 bg-zinc-900'
  if (!p.iconUrl || failed) {
    return <span aria-hidden className={`flex items-center justify-center text-zinc-500 ${box}`}><Plug className="h-6 w-6" /></span>
  }
  return <img src={API_BASE + p.iconUrl} alt="" loading="lazy" onError={() => setFailed(true)} className={`object-contain ${box}`} />
}

/** A command or prompt in a box, with a button that copies it. */
function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard permission: the text is selectable right here.
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-md border border-zinc-700 bg-black/60 py-1.5 pl-4 pr-1.5">
      <code className="min-w-0 flex-1 whitespace-pre-line break-words font-mono text-sm leading-relaxed text-amber-200">{text}</code>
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
