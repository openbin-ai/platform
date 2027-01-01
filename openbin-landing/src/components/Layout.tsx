import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import HexDrift from './HexDrift'
import { DiscordIcon, GitHubIcon } from './ui'
import { links } from '../site'
import iconLight from '../assets/icon-light.png'

/** The frame every page shares: drifting hex background, announcement bar, header, footer. */
export function Layout() {
  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-black text-zinc-100">
      <div className="pointer-events-none fixed inset-0 z-0 opacity-50">
        <HexDrift
          baseColors={['#27272a', '#3f3f46', '#52525b']}
          accentColor="#fbbf24"
          outerVignette
          centerVignette
        />
      </div>

      <ScrollManager />
      <BinnyAnnounceBar />
      <Header />

      <main className="relative z-10 flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

/**
 * Route changes start at the top of the new page, unless the URL carries a
 * hash ("/#install" from another page), in which case that section is
 * scrolled to once it has rendered. Keyed on location.key so clicking the
 * same hash link twice scrolls again.
 */
function ScrollManager() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    const raf = requestAnimationFrame(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    })
    return () => cancelAnimationFrame(raf)
  }, [pathname, hash, key])
  return null
}

/**
 * Announcement bar: the BINNY Desktop release. Links to the BINNY page
 * where the 1-minute run plays. Not dismissible: it's a marketing headline
 * on a static site, not a repeated in-app nag.
 */
// Site-wide announcement bar. Currently: the blog relaunch (Dec 2026).
function BinnyAnnounceBar() {
  return (
    <Link
      to="/#blog"
      className="relative z-20 block border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-200 backdrop-blur transition hover:bg-amber-500/20"
    >
      <span className="font-semibold text-amber-100">The blog is rebuilt.</span> Paste screenshots,
      autosaving drafts, tags and search, link previews, RSS and live project embeds. Posts now share
      the Community feed.{' '}
      <span className="underline decoration-amber-400/50 underline-offset-2">See what changed</span>
    </Link>
  )
}

// One list drives both the desktop nav row and the mobile dropdown so the
// two can't drift. `to` is a route on this site; `href` leaves it.
const navLinks: { label: string; to?: string; href?: string }[] = [
  { label: 'BINNY', to: '/binny' },
  { label: 'Crew', to: '/crew' },
  { label: 'Plugins', to: '/plugins' },
  { label: 'Features', to: '/#features' },
  { label: 'Docs', href: links.docs },
  { label: 'Community', href: links.community },
  { label: 'Blog', href: links.blog },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
]

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  const linkClass = (active: boolean) =>
    `rounded-md px-3 py-2 text-sm font-medium transition hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${active ? 'text-amber-300' : 'text-zinc-200'}`

  const item = ({ label, to, href }: (typeof navLinks)[number], extra = '') =>
    to ? (
      // A hash link ("/#features") is never the current page.
      <NavLink key={label} to={to} onClick={() => setMenuOpen(false)} className={`${linkClass(!to.includes('#') && pathname === to)} ${extra}`}>
        {label}
      </NavLink>
    ) : (
      <a key={label} href={href} onClick={() => setMenuOpen(false)} className={`${linkClass(false)} ${extra}`}>
        {label}
      </a>
    )

  const iconLink = 'rounded-md p-2 text-zinc-300 transition hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400'
  const signIn = 'rounded-md bg-amber-400 px-4 py-2 text-sm font-semibold text-black transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200'

  return (
    // z-30 (above the hero) so the mobile dropdown paints over page content.
    // A solid bar, not bare links: the hex-drift background makes text
    // floating over it hard to read.
    <header className="relative z-30 border-b border-zinc-900 bg-black/70 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
          <img src={iconLight} alt="" className="h-9 w-9" />
          <span className="font-mono text-base font-semibold tracking-[0.08em] text-zinc-100">
            OPENBIN<span className="text-amber-400">.AI</span>
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {navLinks.map((l) => item(l))}
        </nav>

        <div className="hidden items-center gap-1 lg:flex">
          <a href={links.github} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub" className={iconLink}>
            <GitHubIcon className="h-5 w-5" />
          </a>
          <a href={links.discord} target="_blank" rel="noopener noreferrer" aria-label="Join the Discord" className={iconLink}>
            <DiscordIcon className="h-5 w-5" />
          </a>
          <a href={links.app} className={`ml-2 ${signIn}`}>Sign in</a>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(open => !open)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          className="rounded-md border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-200 lg:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        </button>
      </div>

      {menuOpen && (
        <nav aria-label="Main" className="absolute inset-x-0 top-full flex flex-col border-b border-zinc-800 bg-black/95 px-6 pb-5 pt-2 backdrop-blur lg:hidden">
          {navLinks.map((l) => item(l, 'border-b border-zinc-900 py-3 text-base'))}
          <div className="mt-4 flex items-center gap-2">
            <a href={links.app} className={`flex-1 text-center ${signIn}`}>Sign in</a>
            <a href={links.github} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub" className={iconLink}>
              <GitHubIcon className="h-6 w-6" />
            </a>
            <a href={links.discord} target="_blank" rel="noopener noreferrer" aria-label="Join the Discord" className={iconLink}>
              <DiscordIcon className="h-6 w-6" />
            </a>
          </div>
        </nav>
      )}
    </header>
  )
}

type FooterLink = { label: string; to?: string; href?: string; external?: boolean }

const footerColumns: { title: string; items: FooterLink[] }[] = [
  {
    title: 'Product',
    items: [
      { label: 'OpenBin app', href: links.app },
      { label: 'OpenAPK', href: links.openapk },
      { label: 'BINNY', to: '/binny' },
      { label: 'The crew', to: '/crew' },
      { label: 'Plugins', to: '/plugins' },
      { label: 'Install the CLI', to: '/#install' },
      { label: 'Docs', href: links.docs },
    ],
  },
  {
    title: 'Community',
    items: [
      { label: 'Community reports', href: links.community },
      { label: 'Research blog', href: links.blog },
      { label: 'Discord', href: links.discord, external: true },
      { label: 'Weekly CTF', href: `${links.docs}/community/ctf` },
      { label: 'GitHub', href: links.github, external: true },
    ],
  },
  {
    title: 'Project',
    items: [
      { label: 'About', to: '/about' },
      { label: 'Contact', to: '/contact' },
      { label: 'Contributing', href: links.contributing, external: true },
      { label: 'Security policy', href: links.securityPolicy, external: true },
    ],
  },
  {
    title: 'Legal',
    items: [
      { label: 'Terms', href: '/terms.html' },
      { label: 'Privacy', href: '/privacy.html' },
      { label: 'License (AGPL v3)', href: links.license, external: true },
    ],
  },
]

function Footer() {
  const linkClass = 'text-zinc-300 transition hover:text-amber-400'
  return (
    <footer className="relative z-10 border-t border-zinc-900 bg-black/70 backdrop-blur">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
        <div>
          <div className="flex items-center gap-2">
            <img src={iconLight} alt="" className="h-8 w-8" />
            <span className="font-mono text-sm font-semibold tracking-[0.08em] text-zinc-100">
              OPENBIN<span className="text-amber-400">.AI</span>
            </span>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-400">
            The Open Binary Project. A collaborative platform for security research and reverse engineering.
          </p>
          <div className="mt-5 flex items-center gap-1">
            <a href={links.github} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub" className="rounded-md p-2 text-zinc-400 transition hover:text-amber-300">
              <GitHubIcon className="h-5 w-5" />
            </a>
            <a href={links.discord} target="_blank" rel="noopener noreferrer" aria-label="Join the Discord" className="rounded-md p-2 text-zinc-400 transition hover:text-amber-300">
              <DiscordIcon className="h-5 w-5" />
            </a>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {footerColumns.map(({ title, items }) => (
            <div key={title}>
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-zinc-500">{title}</h2>
              <ul className="mt-4 space-y-2.5 text-sm">
                {items.map(({ label, to, href, external }) => (
                  <li key={label}>
                    {to ? (
                      <Link to={to} className={linkClass}>{label}</Link>
                    ) : (
                      <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={linkClass}>{label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-zinc-900">
        <p className="mx-auto max-w-7xl px-6 py-5 font-mono text-xs tracking-wide text-zinc-500">
          © {new Date().getFullYear()} The Open Binary Project · AGPL v3 · Bring your own model key · Free for researchers
        </p>
      </div>
    </footer>
  )
}
