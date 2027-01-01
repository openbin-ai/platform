import { useState } from 'react'
import { BadgeCheck, Plug } from 'lucide-react'
import { API_BASE } from '../site'
import { ACCESS, type PluginSummary } from '../lib/plugins'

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
    <div role="status" className="rounded-xl border border-zinc-800 bg-zinc-950/85 px-6 py-12 text-center">
      <h2 className="text-xl font-semibold text-zinc-50">{title}</h2>
      <div className="mt-2 text-base text-zinc-300">{children}</div>
    </div>
  )
}
