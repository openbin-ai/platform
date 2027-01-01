// The plugin store's public API (PluginPublicController in core). Used by the
// store in the OpenBin app and by the BINNY page on openbin.ai, so nothing
// here may import React. Every string comes from a plugin's author: render it
// as text.

export const pluginListPath = (o: { q?: string; sort?: string; page?: number; size: number }) =>
  `/api/public/plugins?${new URLSearchParams({ q: o.q ?? '', sort: o.sort ?? 'downloads', page: String(o.page ?? 0), size: String(o.size) })}`
export const pluginPath = (id: string) => `/api/public/plugins/${encodeURIComponent(id)}`

/** What to paste into a coding agent. The .md holds the full instructions, so they can improve without a new prompt. */
export const PLUGIN_AGENT_PROMPT = 'Build a BINNY plugin by following these instructions:\nhttps://openbin.ai/binny-plugin.md'
export const PLUGIN_DOCS = 'https://github.com/openbin-ai/binny/blob/main/docs/PLUGINS.md'

export type PluginSummary = {
  id: string
  name: string
  version: string | null // null = every version has been withdrawn
  description: string
  author: { id: string; displayName: string }
  official: boolean
  downloads: number
  platforms: string[]
  access: string[]
  updatedAt: string
  iconUrl: string | null
}

export type PluginPage = { items: PluginSummary[]; page: number; size: number; total: number }

export type PluginDetail = PluginSummary & {
  homepage: string | null
  license: string | null
  keywords: string[]
  permissions: string[]
  requires: string[]
  devices: { usb: string; product: string; name: string }[]
  server: { command: string; args: string[] }
  tools: { name: string; access: string }[]
  agent: { id: string; name: string; title: string; blurb: string } | null
  readme: string | null
  versions: {
    version: string
    sha256: string
    sizeBytes: number
    minBinny: string | null
    publishedAt: string
    yanked: boolean
    yankReason: string | null
  }[]
}

export const ACCESS: Record<string, { label: string; meaning: string; className: string }> = {
  read: { label: 'Read', meaning: 'Observes. Changes nothing on the device.', className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  write: { label: 'Write', meaning: 'Changes the device or what is stored on it.', className: 'border-amber-500/50 bg-amber-500/10 text-amber-300' },
  transmit: { label: 'Transmit', meaning: 'Sends something over the air.', className: 'border-red-500/50 bg-red-500/10 text-red-300' },
}

/** Access levels from harmless to not. */
export function inOrder(access: string[]): string[] {
  return Object.keys(ACCESS).filter((a) => access.includes(a))
}

const PLATFORM: Record<string, string> = { linux: 'Linux', darwin: 'macOS', windows: 'Windows' }

export function platformNames(platforms: string[]): string {
  return platforms.length ? platforms.map((p) => PLATFORM[p] ?? p).join(', ') : 'Linux, macOS, Windows'
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}
