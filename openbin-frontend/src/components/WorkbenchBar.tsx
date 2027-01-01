import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NotificationsBell } from '@shared/components/NotificationsBell'
import { SiteMenu } from '@shared/components/SiteMenu'
import iconUrl from '../assets/icon.png'

const SITE_LINKS: [string, string][] = [
  ['/dashboard', 'Dashboard'], ['/projects', 'Projects'], ['/community', 'Community'], ['/plugins', 'Plugins'], ['/ctf', 'CTF'],
  ['/blog', 'Blog'], ['/docs', 'Docs'], ['/settings/profile', 'Settings'],
]

/**
 * The only chrome above a workspace. It stands in for the site navbar (see
 * Layout), so every state of the page renders it, including loading and error.
 */
export function WorkbenchBar({ title, titleTo, details, children }: {
  title: string
  /** Makes the title a link, e.g. to the project overview. */
  titleTo?: string
  /** File facts and badges after the title. */
  details?: ReactNode
  /** Page actions, before the bell and the menu. */
  children?: ReactNode
}) {
  return (
    <header className="relative z-30 flex h-11 shrink-0 items-center gap-2 border-b border-zinc-800 bg-zinc-950 pl-3 pr-2 text-[13px]">
      <Link to="/projects" className="flex shrink-0 items-center gap-2 text-zinc-400 hover:text-zinc-100">
        <img src={iconUrl} alt="" className="h-6 w-6" />
        <span className="hidden sm:inline">Projects</span>
      </Link>
      <span className="text-zinc-600" aria-hidden>/</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <h1 className="min-w-[4rem] truncate font-semibold text-zinc-50" title={title}>
          {titleTo ? <Link to={titleTo} className="hover:underline">{title}</Link> : title}
        </h1>
        {details}
      </div>
      {children}
      <NotificationsBell accent="amber" />
      <SiteMenu links={SITE_LINKS} themeKey="openbin.theme" accent="amber" Link={Link} />
    </header>
  )
}
