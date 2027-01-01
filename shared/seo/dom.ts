import type { PageMeta } from './sites'

/** This site's origin without a leading www, so both hosts name one address. */
export function siteOrigin(): string {
  return window.location.origin.replace('://www.', '://')
}

/** Write a page's title, description, canonical and robots tags into <head>. */
export function applyPageMeta({ title, description, canonical, noindex }: PageMeta): void {
  document.title = title
  if (description) upsertMeta('description', description)

  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (canonical && !noindex) {
    if (!link) {
      link = document.createElement('link')
      link.rel = 'canonical'
      document.head.appendChild(link)
    }
    link.href = new URL(canonical, siteOrigin()).href
  } else {
    link?.remove()
  }

  for (const name of ['robots', 'googlebot']) {
    const el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
    if (noindex) {
      if (el) el.dataset.initial ??= el.content
      upsertMeta(name, 'noindex')
    } else if (el?.dataset.initial) {
      el.content = el.dataset.initial
    } else if (el?.content === 'noindex') {
      el.remove()
    }
  }
}

function upsertMeta(name: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.name = name
    document.head.appendChild(el)
  }
  el.content = content
}
