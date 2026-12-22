// Blog embeds: a bare link to an OpenBin/OpenAPK project or community report,
// alone on its own line, renders as a live card; a bare SHA-256 renders as a
// hash chip with lookup links. A link with its own text ([text](url)) stays a
// plain link, so authors can always opt out.

export type Embed =
  | { kind: 'project'; id: string; href: string }
  | { kind: 'report'; id: string; href: string }
  | { kind: 'hash'; sha256: string }

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const PROJECT = new RegExp(`^/(?:public/)?projects/(${UUID})(?:/[^?#]*)?$`, 'i')
const REPORT = new RegExp(`^/community/reports/(${UUID})/?$`, 'i')
const HASH = /^(?:sha256:)?([a-f0-9]{64})$/i

/** Hosts whose links unfurl. The current origin is always added by the caller. */
export const EMBED_HOSTS = ['app.openbin.ai', 'openbin.ai', 'www.openbin.ai', 'openapk.ai', 'www.openapk.ai']

/**
 * Embed for a paragraph that is exactly one bare link (`text === href`), or
 * null. Only http(s) links on an allowed host qualify.
 */
export function embedForLink(href: string, text: string, hosts: string[]): Embed | null {
  if (text.trim() !== href.trim()) return null
  let u: URL
  try {
    u = new URL(href)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (!hosts.includes(u.host.toLowerCase())) return null
  const path = u.pathname.replace(/\/+$/, '') || '/'
  const p = PROJECT.exec(path)
  if (p) return { kind: 'project', id: p[1].toLowerCase(), href }
  const r = REPORT.exec(path)
  if (r) return { kind: 'report', id: r[1].toLowerCase(), href }
  return null
}

/** Embed for a paragraph that is exactly one bare SHA-256, or null. */
export function embedForText(text: string): Embed | null {
  const m = HASH.exec(text.trim())
  return m ? { kind: 'hash', sha256: m[1].toLowerCase() } : null
}

/** Public lookups for a sample hash. Only the hash goes in the URL. */
export function hashLookups(sha256: string): { label: string; href: string }[] {
  return [
    { label: 'VirusTotal', href: `https://www.virustotal.com/gui/file/${sha256}` },
    { label: 'MalwareBazaar', href: `https://bazaar.abuse.ch/sample/${sha256}/` },
  ]
}
