// Lines up the markdown source with its rendered preview (blog editor split
// view). Everything here is pure; shared/blog/useScrollSync.ts does the DOM.

type HastRoot = { children: { type: string; position?: { start: { line: number } } }[] }

/**
 * Rehype plugin: reports the 1-based source line each top-level block starts
 * on. Raw HTML is skipped because react-markdown renders it as bare text, not
 * an element, and callers match these lines to element children by index.
 */
export function rehypeBlockLines(onBlocks: (lines: number[]) => void) {
  return (tree: HastRoot) => {
    const lines: number[] = []
    for (const n of tree.children) {
      if (n.type !== 'element') continue
      // Generated blocks (the footnotes section) have no source position.
      lines.push(n.position?.start.line ?? lines[lines.length - 1] ?? 1)
    }
    onBlocks(lines)
  }
}

/** Piecewise-linear map through (from[i], to[i]); both lists ascending. */
export function interpolate(from: number[], to: number[], x: number): number {
  const last = from.length - 1
  if (last < 0) return 0
  if (x <= from[0]) return to[0]
  if (x >= from[last]) return to[last]
  let i = 1
  while (from[i] < x) i++
  const span = from[i] - from[i - 1]
  return span === 0 ? to[i] : to[i - 1] + ((x - from[i - 1]) / span) * (to[i] - to[i - 1])
}

export type Pane = { scrollTop: number; clientHeight: number; scrollHeight: number }

/**
 * Where the preview should scroll for the editor's current position.
 *
 * The matched point slides from the top of the viewport (editor at the start)
 * to the bottom (editor at the end), so both panes reach both ends together.
 */
export function syncedScrollTop(
  editor: Pane, preview: Pick<Pane, 'clientHeight' | 'scrollHeight'>, editorTops: number[], previewTops: number[],
): number {
  const max = editor.scrollHeight - editor.clientHeight
  const f = max > 0 ? Math.min(1, Math.max(0, editor.scrollTop / max)) : 0
  const y = interpolate(
    [0, ...editorTops, editor.scrollHeight],
    [0, ...previewTops, preview.scrollHeight],
    editor.scrollTop + f * editor.clientHeight,
  )
  return Math.max(0, y - f * preview.clientHeight)
}

/** The block holding `line`, and how far through it (0..1) that line is. */
export function locateLine(lines: number[], line: number, totalLines: number): { index: number; fraction: number } | null {
  let index = -1
  for (let i = 0; i < lines.length && lines[i] <= line; i++) index = i
  if (index < 0) return null
  const end = lines[index + 1] ?? totalLines + 1
  return { index, fraction: Math.min(1, (line - lines[index]) / Math.max(1, end - lines[index])) }
}
