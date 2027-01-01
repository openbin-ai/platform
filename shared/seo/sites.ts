/**
 * What search engines are told about each app's routes. One list, read twice:
 * RouteMeta applies it in the browser, and the build writes it into a
 * per-route HTML file (see routePagesPlugin.ts) so it is there before any
 * JavaScript runs.
 *
 * Docs pages are not here: their titles live in shared/docs/content.tsx, which
 * the build reads through appPages.ts.
 */
export type SiteApp = 'openbin' | 'openapk'

export type SitePage = {
  path: string
  title: string
  description: string
  /** Absolute URL, when the main copy of this page lives somewhere else. */
  canonical?: string
  /** False for pages that should stay out of the sitemap. */
  sitemap?: boolean
}

export const SITE_ORIGIN: Record<SiteApp, string> = {
  openbin: 'https://app.openbin.ai',
  openapk: 'https://openapk.ai',
}

export const SITE_NAME: Record<SiteApp, string> = { openbin: 'OpenBin', openapk: 'OpenAPK' }

const HOME: Record<SiteApp, SitePage> = {
  openbin: {
    path: '/',
    title: 'OpenBin — AI reverse engineering workspace',
    description:
      'Decompile native binaries, npm and PyPI packages and scripts, ask AI about the code, and publish what you find. Free and open source.',
  },
  openapk: {
    path: '/',
    title: 'OpenAPK — Free AI APK Decompiler & Android Reverse Engineering',
    description:
      'OpenAPK — part of The Open Binary Project (OpenBin) — is a free, open-source, AI-powered Android reverse engineering platform. Decompile APKs online with JADX, walk the source like an IDE, recreate obfuscated crypto, and ship MAR/VRR reports with your own LLM. Cloud-based and collaborative.',
  },
}

function common(app: SiteApp): SitePage[] {
  const name = SITE_NAME[app]
  const subject = app === 'openapk' ? 'Android apps' : 'binaries, packages and scripts'
  return [
    {
      path: '/community',
      title: `Community malware and reverse engineering reports | ${name}`,
      description: `Reverse engineering reports on ${subject}, published by researchers in the ${name} community. Search by keyword, malware type, tag or SHA-256.`,
    },
    {
      path: '/community/researchers',
      title: `Reverse engineering researchers | ${name}`,
      description: `Find and follow the researchers publishing malware analysis and reverse engineering work on ${name}.`,
    },
    {
      path: '/blog',
      title: `Reverse engineering and malware research blog | ${name}`,
      description: 'Write-ups on malware analysis, reverse engineering and security tooling from the OpenBin community.',
      // Both apps show the same posts; app.openbin.ai is the main copy.
      ...(app === 'openapk' ? { canonical: `${SITE_ORIGIN.openbin}/blog`, sitemap: false } : {}),
    },
    { path: '/terms', title: `Terms of service | ${name}`, description: `The terms for using ${name}.` },
    { path: '/privacy', title: `Privacy policy | ${name}`, description: `What ${name} collects, why, and how to have it deleted.` },
  ]
}

const CTF: SitePage = {
  path: '/ctf',
  title: 'Weekly reverse engineering CTF | OpenBin',
  description: 'Reverse engineering challenges with a public leaderboard. Solve them in the browser on OpenBin.',
}

const PLUGINS: SitePage = {
  path: '/plugins',
  title: 'BINNY plugins: give the agent new hardware and tools | OpenBin',
  description:
    'Browse free plugins for BINNY, the open source reverse-engineering agent. Each one adds tools, skills and sometimes a new crew member.',
}

export function staticPages(app: SiteApp): SitePage[] {
  return [HOME[app], ...common(app), ...(app === 'openbin' ? [CTF, PLUGINS] : [])]
}

/** Public pages whose own title arrives with their data. */
const PUBLIC_DETAIL = [
  /^\/blog\/(?!new$)[^/]+$/,
  /^\/community\/reports\/[^/]+$/,
  /^\/public\/projects\/[^/]+$/,
  /^\/u\/[^/]+$/,
  /^\/ctf\/[^/]+$/,
  /^\/plugins\/[^/]+$/,
  /^\/docs(\/.*)?$/,
]

export type PageMeta = {
  title: string
  description?: string
  /** Path on this site, or an absolute URL. Omit for no canonical tag. */
  canonical?: string
  noindex?: boolean
}

/** The tags for a path before any page-specific data has loaded. */
export function routeMeta(app: SiteApp, pathname: string): PageMeta {
  const path = pathname.replace(/\/+$/, '') || '/'
  const page = staticPages(app).find((p) => p.path === path)
  if (page) return { title: page.title, description: page.description, canonical: page.canonical ?? page.path }
  if (PUBLIC_DETAIL.some((re) => re.test(path))) {
    return { title: SITE_NAME[app], description: HOME[app].description, canonical: path }
  }
  // Signed-in screens and unknown addresses.
  return { title: SITE_NAME[app], description: HOME[app].description, noindex: true }
}

/**
 * Canonical URL for content that both apps can show but one of them owns:
 * blog posts and BIN reports belong to OpenBin, APK reports to OpenAPK. On any
 * other host (self-hosted, dev) the page is its own canonical.
 */
export function ownedCanonical(owner: SiteApp, path: string, origin: string): string {
  const hosted = Object.values(SITE_ORIGIN).includes(origin)
  return hosted ? SITE_ORIGIN[owner] + path : path
}
