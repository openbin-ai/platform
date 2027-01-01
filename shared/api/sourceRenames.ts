// Applies a project's renames to decompiled APK source in the browser.
// KEEP IN SYNC with ContentRenamer.java, which explains the rules.

export type RenameEntry = {
  id: string
  original: string
  suggested: string
  scope: string
  status: string
  sourcePath: string | null
}

/** sourcePath prefix for a rename that applies in one file only. */
export const FILE_TAG = 'file:'

export type SourceRenamer = {
  empty: boolean
  apply: (path: string, text: string) => string
  /** The applied rename that makes `path` display `shown`, if any. */
  sourceOf: (path: string, shown: string) => RenameEntry | null
  /** Every applied rename, in effect order. */
  entries: RenameEntry[]
}

export function sourceRenamer(renames: RenameEntry[]): SourceRenamer {
  const global = new Map<string, RenameEntry>()
  const byFile = new Map<string, Map<string, RenameEntry>>()
  const phrases: [RegExp, string][] = []
  const entries = renames.filter((r) => r.status === 'APPLIED' && r.scope !== 'variable')
  for (const r of entries) {
    if (r.sourcePath?.startsWith(FILE_TAG)) {
      const path = r.sourcePath.slice(FILE_TAG.length)
      if (!byFile.has(path)) byFile.set(path, new Map())
      byFile.get(path)!.set(r.original, r)
    } else if ([...Array(r.original.length).keys()].every((i) => isPart(r.original, i))) {
      if (!global.has(r.original)) global.set(r.original, r)
    } else {
      phrases.push([new RegExp(`\\b${r.original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), r.suggested])
    }
  }
  const none = new Map<string, RenameEntry>()
  return {
    empty: entries.length === 0,
    entries,
    apply(path, text) {
      const local = byFile.get(path) ?? none
      let out = local.size === 0 && global.size === 0 ? text : substitute(path, text, local, global)
      for (const [re, to] of phrases) out = out.replace(re, () => to)
      return out
    },
    sourceOf(path, shown) {
      const local = byFile.get(path) ?? none
      for (const r of local.values()) if (r.suggested === shown) return r
      for (const r of global.values()) if (r.suggested === shown && !local.has(r.original)) return r
      return null
    },
  }
}

function substitute(path: string, text: string, local: Map<string, RenameEntry>, global: Map<string, RenameEntry>): string {
  const code = path.endsWith('.java') || path.endsWith('.kt')
  const n = text.length
  let out = ''
  let copied = 0 // text[0..copied) is already in `out`
  let lineStart = true
  let header = false
  for (let i = 0; i < n;) {
    if (lineStart) {
      header = code && (text.startsWith('package ', i) || text.startsWith('import ', i))
      lineStart = false
    }
    const c = text[i]
    if (c === '\n') {
      lineStart = true
      i++
    } else if (code && (c === '"' || c === "'")) {
      i = literalEnd(text, i, c)
    } else if (isPart(text, i)) {
      let end = i + 1
      while (end < n && isPart(text, end)) end++
      const word = text.slice(i, end)
      const r = (header ? undefined : local.get(word)) ?? global.get(word)
      if (r) {
        out += text.slice(copied, i) + r.suggested
        copied = end
      }
      i = end
    } else {
      i++
    }
  }
  return copied === 0 ? text : out + text.slice(copied)
}

/** Index after the literal opening at `i`, or i + 1 if it never closes (an apostrophe in a comment). */
function literalEnd(s: string, i: number, quote: string): number {
  // The longest char literal is a unicode escape, 8 characters with quotes.
  const limit = quote === "'" ? Math.min(s.length, i + 8) : s.length
  for (let j = i + 1; j < limit; j++) {
    const c = s[j]
    if (c === '\n') break
    if (c === '\\') j++
    else if (c === quote) return j + 1
  }
  return i + 1
}

function isPart(s: string, i: number): boolean {
  const c = s.charCodeAt(i)
  if (c < 128) return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95 || c === 36
  return (c >= 0xd800 && c <= 0xdfff) || /[\p{L}\p{Nd}]/u.test(s[i])
}
