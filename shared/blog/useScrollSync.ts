import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { locateLine, syncedScrollTop } from '@shared/api/scrollSync'

/** A textarea scroll this soon after an edit came from typing, not the user. */
const TYPING_MS = 150

/**
 * Keeps the split-view preview on whatever is being edited.
 *
 * One way only, editor → preview: scrolling the preview by hand never moves
 * the text being written, and the next edit brings the preview back only if
 * the edited block is out of sight.
 */
export function useScrollSync(taRef: RefObject<HTMLTextAreaElement | null>, body: string, active: boolean) {
  const paneRef = useRef<HTMLDivElement | null>(null)
  /** The `.prose` element: its element children are the rendered blocks. */
  const contentRef = useRef<HTMLDivElement | null>(null)
  const lines = useRef<number[]>([])
  const editedAt = useRef(0)
  const measured = useRef<{ body: string; width: number; lines: number[]; tops: number[] } | null>(null)

  const onBlocks = useCallback((l: number[]) => { lines.current = l }, [])

  const syncScroll = useCallback(() => {
    const ta = taRef.current
    const pane = paneRef.current
    const blocks = matchedBlocks(contentRef.current, lines.current)
    if (!ta || !pane) return
    // No match (nothing rendered yet) falls back to plain proportional scroll.
    let tops: number[] = []
    if (blocks.length) {
      const m = measured.current
      if (m && m.body === ta.value && m.width === ta.clientWidth && m.lines === lines.current) tops = m.tops
      else {
        tops = sourceTops(ta, lines.current)
        measured.current = { body: ta.value, width: ta.clientWidth, lines: lines.current, tops }
      }
    }
    pane.scrollTop = syncedScrollTop(ta, pane, tops, blocks.map((b) => topIn(pane, b)))
  }, [taRef])

  const followCaret = useCallback(() => {
    const ta = taRef.current
    const pane = paneRef.current
    const blocks = matchedBlocks(contentRef.current, lines.current)
    if (!ta || !pane || !blocks.length) return
    const line = ta.value.slice(0, ta.selectionEnd).split('\n').length
    const at = locateLine(lines.current, line, ta.value.split('\n').length)
    if (!at) return
    const el = blocks[at.index]
    const y = topIn(pane, el) + at.fraction * el.getBoundingClientRect().height
    const margin = Math.min(48, pane.clientHeight / 4)
    if (y < pane.scrollTop || y > pane.scrollTop + pane.clientHeight - margin) {
      pane.scrollTop = y - pane.clientHeight / 2
    }
  }, [taRef])

  useEffect(() => {
    if (!active || document.activeElement !== taRef.current) return
    editedAt.current = performance.now()
    followCaret()
  }, [active, body, followCaret, taRef])

  useEffect(() => { if (active) syncScroll() }, [active, syncScroll])

  const onEditorScroll = useCallback(() => {
    if (!active) return
    if (performance.now() - editedAt.current < TYPING_MS) followCaret()
    else syncScroll()
  }, [active, followCaret, syncScroll])

  return { paneRef, contentRef, onBlocks, onEditorScroll }
}

function matchedBlocks(content: HTMLElement | null, lines: number[]): Element[] {
  const els = content ? Array.from(content.children) : []
  return els.length === lines.length ? els : []
}

function topIn(pane: HTMLElement, el: Element): number {
  return el.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientTop + pane.scrollTop
}

/**
 * Pixel offset of each source line inside the textarea. A textarea can't
 * report this and its lines wrap, so lay the same text out in a hidden copy.
 */
function sourceTops(ta: HTMLTextAreaElement, lines: number[]): number[] {
  const cs = getComputedStyle(ta)
  const mirror = document.createElement('div')
  Object.assign(mirror.style, {
    position: 'absolute', visibility: 'hidden', top: '0', left: '0',
    boxSizing: 'border-box', width: `${ta.clientWidth}px`, padding: cs.padding,
    font: cs.font, letterSpacing: cs.letterSpacing, tabSize: cs.tabSize,
    whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
  })
  const src = ta.value.split('\n')
  const starts = [1, ...lines]
  const parts = starts.map((from, i) => {
    const div = document.createElement('div')
    const chunk = src.slice(from - 1, (starts[i + 1] ?? src.length + 1) - 1)
    // The closing newline adds no line of its own, but keeps blank ones.
    if (chunk.length) div.textContent = chunk.join('\n') + '\n'
    mirror.append(div)
    return div
  })
  document.body.append(mirror)
  const tops = parts.slice(1).map((d) => d.offsetTop)
  mirror.remove()
  return tops
}
