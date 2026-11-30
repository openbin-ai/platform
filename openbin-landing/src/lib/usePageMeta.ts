import { useEffect } from 'react'

/**
 * Per-route title, description and canonical. index.html carries the home
 * page's tags (and the Open Graph card every route shares, since the site
 * is one HTML file); this rewrites the three a search engine reads after it
 * has run the page.
 */
export function usePageMeta(title: string, description: string, path: string) {
  useEffect(() => {
    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `https://openbin.ai${path}`)
  }, [title, description, path])
}
