// Pure markdown-editing helpers for the blog editor's toolbar and shortcuts.
//
// Every helper takes the textarea's value + selection and returns the new
// value + selection, so the editor stays a plain <textarea> (native undo,
// spellcheck, IME, mobile keyboards) and this logic stays testable.

export type Edit = { value: string; start: number; end: number }

/** Wrap the selection in `before`/`after`, or unwrap if it's already wrapped. */
export function wrap(e: Edit, before: string, after = before, placeholder = 'text'): Edit {
  const { value, start, end } = e
  const sel = value.slice(start, end)
  const outerBefore = value.slice(start - before.length, start)
  const outerAfter = value.slice(end, end + after.length)
  if (outerBefore === before && outerAfter === after) {
    return {
      value: value.slice(0, start - before.length) + sel + value.slice(end + after.length),
      start: start - before.length,
      end: end - before.length,
    }
  }
  const inner = sel || placeholder
  return {
    value: value.slice(0, start) + before + inner + after + value.slice(end),
    start: start + before.length,
    end: start + before.length + inner.length,
  }
}

/** Toggle a prefix (`## `, `> `, `- `, `1. `) on every line the selection touches. */
export function prefixLines(e: Edit, prefix: string): Edit {
  const { value, start, end } = e
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const nl = value.indexOf('\n', end)
  const lineEnd = nl === -1 ? value.length : nl
  const lines = value.slice(lineStart, lineEnd).split('\n')
  const all = lines.every((l) => l.startsWith(prefix))
  const out = lines.map((l, i) => {
    if (all) return l.slice(prefix.length)
    // Numbered lists count up rather than repeating "1."
    const p = prefix === '1. ' ? `${i + 1}. ` : prefix
    return l.startsWith(p) ? l : p + l
  }).join('\n')
  return {
    value: value.slice(0, lineStart) + out + value.slice(lineEnd),
    start: lineStart,
    end: lineStart + out.length,
  }
}

/** `[selection](url)` with the url selected so the author can paste over it. */
export function link(e: Edit): Edit {
  const { value, start, end } = e
  const text = value.slice(start, end) || 'link text'
  const url = 'https://'
  const ins = `[${text}](${url})`
  const urlStart = start + text.length + 3
  return {
    value: value.slice(0, start) + ins + value.slice(end),
    start: urlStart,
    end: urlStart + url.length,
  }
}

/** Fenced block around the selection, on its own lines. */
export function codeBlock(e: Edit, lang = ''): Edit {
  const { value, start, end } = e
  const sel = value.slice(start, end) || 'code'
  const lead = start > 0 && value[start - 1] !== '\n' ? '\n' : ''
  const trail = end < value.length && value[end] !== '\n' ? '\n' : ''
  const open = `${lead}\`\`\`${lang}\n`
  const ins = `${open}${sel}\n\`\`\`${trail}`
  return {
    value: value.slice(0, start) + ins + value.slice(end),
    start: start + open.length,
    end: start + open.length + sel.length,
  }
}

/** Insert text at the caret (replacing any selection); caret lands after it. */
export function insert(e: Edit, text: string): Edit {
  const { value, start, end } = e
  return {
    value: value.slice(0, start) + text + value.slice(end),
    start: start + text.length,
    end: start + text.length,
  }
}

/** Replace the first occurrence of `find` (an upload placeholder) with `text`. */
export function replaceToken(value: string, find: string, text: string): string {
  const i = value.indexOf(find)
  return i === -1 ? value : value.slice(0, i) + text + value.slice(i + find.length)
}

/** Alt text from a filename: "Screenshot 2026-12-21 at 10.03.png" -> "Screenshot 2026-12-21 at 10.03". */
export function altFromFilename(name: string): string {
  const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/[[\]]/g, '').trim()
  return base || 'image'
}
