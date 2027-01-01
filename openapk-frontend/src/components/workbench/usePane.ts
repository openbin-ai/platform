import { useCallback, useEffect, useState } from 'react'

type PaneOptions = { key: string; side: 'left' | 'right'; initial: number; min: number; max: number; openFrom: number }

function read(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}

/**
 * A side pane that can be dragged, nudged with the arrow keys and collapsed.
 * Width and open state are remembered. Until the user chooses, the pane
 * starts open only on windows at least `openFrom` px wide.
 */
export function usePane({ key, side, initial, min, max, openFrom }: PaneOptions) {
  const clamp = useCallback((n: number) => Math.min(max, Math.max(min, n)), [min, max])
  const [width, setWidth] = useState(() => clamp(parseInt(read(key) ?? '', 10) || initial))
  const [open, setOpen] = useState(() => {
    const saved = read(`${key}.open`)
    return saved === null ? window.innerWidth >= openFrom : saved === '1'
  })

  useEffect(() => {
    try { window.localStorage.setItem(key, String(width)) } catch { /* storage blocked */ }
  }, [key, width])

  const setOpenSaved = useCallback((next: boolean) => {
    setOpen(next)
    try { window.localStorage.setItem(`${key}.open`, next ? '1' : '0') } catch { /* storage blocked */ }
  }, [key])

  const grow = side === 'left' ? 1 : -1
  const handle = {
    role: 'separator',
    tabIndex: 0,
    'aria-orientation': 'vertical',
    'aria-valuenow': width,
    'aria-valuemin': min,
    'aria-valuemax': max,
    title: 'Drag to resize, double-click to reset',
    className: `pane-handle pane-handle-${side}`,
    onDoubleClick: () => setWidth(initial),
    onKeyDown: (e: React.KeyboardEvent) => {
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!dir) return
      e.preventDefault()
      setWidth(w => clamp(w + dir * grow * 24))
    },
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const from = e.clientX
      const el = e.currentTarget
      const move = (ev: PointerEvent) => setWidth(clamp(width + (ev.clientX - from) * grow))
      const stop = () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', stop)
        el.removeEventListener('pointercancel', stop)
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', stop)
      el.addEventListener('pointercancel', stop)
    },
  } as const

  return { width, open, setOpen: setOpenSaved, handle }
}
