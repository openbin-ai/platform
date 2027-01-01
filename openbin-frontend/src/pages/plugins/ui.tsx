import { useState } from 'react'
import { BadgeCheck, Check, Copy, Plug } from 'lucide-react'
import { API_BASE } from '@shared/api/client'
import { ACCESS, type PluginSummary } from '@shared/api/plugins'

/** The plugin's own icon, or a plug when it has none (or it fails to load). */
export function PluginIcon({ plugin, className }: { plugin: PluginSummary; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!plugin.iconUrl || failed) {
    return (
      <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 ${className}`}>
        <Plug className="h-1/2 w-1/2" />
      </span>
    )
  }
  return (
    <img
      src={API_BASE + plugin.iconUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 object-contain ${className}`}
    />
  )
}

export function AccessBadge({ access }: { access: string }) {
  const a = ACCESS[access]
  return (
    <span title={a?.meaning} className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${a?.className ?? 'border-zinc-700 text-zinc-300'}`}>
      {a?.label ?? access}
    </span>
  )
}

export function OfficialBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-300">
      <BadgeCheck aria-hidden className="h-4 w-4" /> Made by OpenBin
    </span>
  )
}

export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
      <h2 className="text-lg font-semibold text-zinc-100">{title}</h2>
      <div className="mt-2 text-sm text-zinc-400">{children}</div>
    </div>
  )
}

/** A command or prompt in a box, with a button that copies it. */
export function CopyText({ text }: { text: string }) {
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
    <div className="flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-950 py-1.5 pl-4 pr-1.5">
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
