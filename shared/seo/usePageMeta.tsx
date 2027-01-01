import { useEffect } from 'react'
import { applyPageMeta } from './dom'
import { routeMeta, type PageMeta, type SiteApp } from './sites'

/**
 * Head tags for a page whose title comes with its data. Pass null while
 * loading: RouteMeta has already set the route's defaults, and sets the next
 * route's on navigation, so there is nothing to restore.
 */
export function usePageMeta(meta: PageMeta | null): void {
  const { title, description, canonical, noindex } = meta ?? {}
  useEffect(() => {
    if (title) applyPageMeta({ title, description, canonical, noindex })
  }, [title, description, canonical, noindex])
}

/**
 * Sets every route's default tags. Render it BEFORE <Routes>: effects run in
 * tree order, so a page that knows better overwrites these.
 */
export function RouteMeta({ app, useLocation }: { app: SiteApp; useLocation: () => { pathname: string } }) {
  const { pathname } = useLocation()
  useEffect(() => {
    applyPageMeta(routeMeta(app, pathname))
  }, [app, pathname])
  return null
}
