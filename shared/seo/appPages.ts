import { DOC_SECTIONS } from '../docs/content'
import { pageVisible } from '../docs/types'
import { SITE_NAME, SITE_ORIGIN, staticPages, type SiteApp, type SitePage } from './sites'

/** Every fixed public page of an app, docs included. Read at build time only. */
export function appPages(app: SiteApp): SitePage[] {
  const docs = DOC_SECTIONS.filter((s) => pageVisible(app, s)).flatMap((s) =>
    s.pages
      .filter((p) => pageVisible(app, p))
      .map((p) => ({
        path: `/docs/${s.id}/${p.slug}`,
        title: `${p.title} · ${SITE_NAME[app]} docs`,
        description: p.summary,
      })),
  )
  // Bare /docs opens the first page.
  const index = { ...docs[0], path: '/docs', canonical: SITE_ORIGIN[app] + docs[0].path, sitemap: false }
  return [...staticPages(app), index, ...docs]
}

export const openbin = appPages('openbin')
export const openapk = appPages('openapk')
