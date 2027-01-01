import { useEffect, useRef, useState } from 'react'
import { detectLang, highlight } from '../../syntax/highlight'

/** A request to show a line. A new object repeats the jump, even to the same line. */
export type LineJump = { path: string; line: number }

export function CodeView({ code, path, jump }: { code: string; path: string; jump: LineJump | null }) {
  const [rendered, setRendered] = useState<{ path: string; html: string } | null>(null)
  const host = useRef<HTMLDivElement | null>(null)
  const handled = useRef<LineJump | null>(null)

  useEffect(() => {
    let cancelled = false
    void highlight(code, detectLang(path)).then(html => { if (!cancelled) setRendered({ path, html }) })
    return () => { cancelled = true }
  }, [code, path])

  // After a rename the old render stays up until the new one is ready, so the
  // scroll position survives. Another file's render is never shown.
  const html = rendered?.path === path ? rendered.html : null

  useEffect(() => {
    // Each jump runs once: re-rendering after a rename must not scroll back.
    if (html === null || !jump || jump.path !== path || handled.current === jump) return
    handled.current = jump
    const el = host.current?.querySelectorAll<HTMLElement>('.line')[jump.line - 1]
    if (!el) return
    el.scrollIntoView({ block: 'center' })
    el.classList.add('search-flash')
    const t = setTimeout(() => el.classList.remove('search-flash'), 1600)
    return () => { clearTimeout(t); el.classList.remove('search-flash') }
  }, [html, jump, path])

  if (html === null) return <pre className="code-plain">{code}</pre>
  return <div ref={host} className="shiki-host code-lines" dangerouslySetInnerHTML={{ __html: html }} />
}
