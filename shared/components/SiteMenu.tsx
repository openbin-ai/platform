import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useAuth } from 'react-oidc-context'
import { Menu } from 'lucide-react'
import { ThemeToggle } from '@shared/components/ThemeToggle'
import { useDmUnread } from '@shared/components/dm/useDmUnread'

/** Site navigation folded into one button, for pages without the navbar. */
export function SiteMenu({ links, themeKey, accent, Link }: {
  links: [to: string, label: string][]
  themeKey: string
  accent: 'purple' | 'amber'
  /** Injected: shared/ never imports react-router-dom. */
  Link: ComponentType<{ to: string; className?: string; onClick?: () => void; children?: ReactNode }>
}) {
  const auth = useAuth()
  const unread = useDmUnread()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open])

  const item = 'block w-full px-3 py-1.5 text-left text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={unread > 0 ? `Menu, ${unread} unread messages` : 'Menu'} title="Menu" className="wb-icon relative">
        <Menu size={16} aria-hidden />
        {unread > 0 && <span className={`absolute right-0.5 top-0.5 h-2 w-2 rounded-full ${accent === 'amber' ? 'bg-amber-500' : 'bg-purple-500'}`} />}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-48 rounded-sm border border-zinc-700 bg-zinc-900 py-1 shadow-xl">
          {links.map(([to, label]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} className={item}>{label}</Link>
          ))}
          <Link to="/messages" onClick={() => setOpen(false)} className={item}>
            Messages{unread > 0 && ` (${unread})`}
          </Link>
          <div className="my-1 flex items-center justify-between border-y border-zinc-800 px-3 py-1.5 text-zinc-300">
            Theme <ThemeToggle storageKey={themeKey} />
          </div>
          <button onClick={() => void auth.signoutRedirect()} className={item}>Sign out</button>
        </div>
      )}
    </div>
  )
}
