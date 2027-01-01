import type { SitePage } from './sites'

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The built index.html with one route's own head tags in place of the shared ones. */
export function pageHtml(html: string, page: SitePage, origin: string): string {
  const url = page.canonical ?? origin + page.path
  const tags: [attr: string, key: string, value: string][] = [
    ['name', 'description', page.description],
    ['property', 'og:title', page.title],
    ['property', 'og:description', page.description],
    ['property', 'og:url', url],
    ['name', 'twitter:title', page.title],
    ['name', 'twitter:description', page.description],
  ]
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
  const missing = [`<link rel="canonical" href="${esc(url)}" />`]
  for (const [attr, key, value] of tags) {
    const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`
    const existing = new RegExp(`<meta ${attr}="${key}"[^>]*>`)
    if (existing.test(out)) out = out.replace(existing, () => tag)
    else missing.push(tag)
  }
  return out.replace('</head>', () => `  ${missing.join('\n    ')}\n  </head>`)
}

export function sitemapXml(pages: SitePage[], origin: string): string {
  const urls = pages
    .filter((p) => p.sitemap !== false)
    .map((p) => `  <url><loc>${esc(origin + p.path)}</loc></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`
}
