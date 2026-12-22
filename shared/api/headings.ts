// Heading ids + table of contents for rendered markdown.
//
// The TOC is built from the markdown SOURCE, and the renderer assigns ids to
// headings as it meets them; both walk headings in document order through
// the same slugger, so a TOC link always matches its heading's id.

export type TocEntry = { depth: 2 | 3; text: string; id: string }

/** GitHub-style: lowercase, strip punctuation, spaces to dashes. */
export function headingSlug(text: string): string {
  const s = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
  return s || 'section'
}

/** Dedupes repeats the way GitHub does: "setup", "setup-1", "setup-2". */
export function createSlugger(): (text: string) => string {
  const seen = new Map<string, number>()
  return (text: string) => {
    const base = headingSlug(text)
    const n = seen.get(base)
    seen.set(base, (n ?? -1) + 1)
    return n === undefined ? base : `${base}-${n + 1}`
  }
}

/** Plain text of inline markdown, close enough to what react-markdown renders. */
export function inlineText(md: string): string {
  return md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+#+\s*$/, '')
    .trim()
}

/**
 * h2/h3 entries of a markdown document. Every ATX heading (h1-h6) goes
 * through the slugger so dedupe counters match the renderer's, but only
 * h2/h3 are returned. Headings inside fenced code are not headings.
 */
export function extractToc(md: string): TocEntry[] {
  const slug = createSlugger()
  const out: TocEntry[] = []
  let fence: string | null = null
  for (const line of md.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)
    if (f) {
      if (fence === null) fence = f[1][0]
      else if (f[1][0] === fence) fence = null
      continue
    }
    if (fence !== null) continue
    const m = /^\s{0,3}(#{1,6})\s+(.+)$/.exec(line)
    if (!m) continue
    const text = inlineText(m[2])
    const id = slug(text)
    const depth = m[1].length
    if (depth === 2 || depth === 3) out.push({ depth, text, id })
  }
  return out
}
