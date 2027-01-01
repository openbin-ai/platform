import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageHtml, sitemapXml } from './head.ts'
import { ownedCanonical, routeMeta, staticPages } from './sites.ts'

const BASE = `<html><head>
    <title>Home</title>
    <meta name="description" content="home" />
    <link rel="canonical" href="https://x.test/" />
    <meta property="og:title" content="Home" />
  </head><body></body></html>`

test('a route page carries its own tags exactly once', () => {
  const html = pageHtml(BASE, { path: '/a', title: 'A & "B" $1', description: 'about <a>' }, 'https://x.test')
  assert.match(html, /<title>A &amp; &quot;B&quot; \$1<\/title>/)
  assert.equal(html.match(/rel="canonical"/g)?.length, 1)
  assert.match(html, /rel="canonical" href="https:\/\/x\.test\/a"/)
  assert.equal(html.match(/name="description"/g)?.length, 1)
  assert.match(html, /content="about &lt;a&gt;"/)
  assert.equal(html.match(/og:title/g)?.length, 1)
  assert.match(html, /og:url" content="https:\/\/x\.test\/a"/)
  assert.doesNotMatch(html, /Home/)
})

test('the sitemap leaves out pages whose main copy is elsewhere', () => {
  assert.match(sitemapXml(staticPages('openbin'), 'https://app.openbin.ai'), /app\.openbin\.ai\/blog</)
  assert.doesNotMatch(sitemapXml(staticPages('openapk'), 'https://openapk.ai'), /\/blog</)
})

test('no two pages of an app share a title or path', () => {
  for (const app of ['openbin', 'openapk'] as const) {
    const pages = staticPages(app)
    assert.equal(new Set(pages.map((p) => p.title)).size, pages.length)
    assert.equal(new Set(pages.map((p) => p.path)).size, pages.length)
  }
})

test('public routes are indexable, private and unknown ones are not', () => {
  for (const p of ['/', '/community/', '/blog/a-post', '/community/reports/1', '/public/projects/1', '/u/1', '/plugins', '/plugins/demo', '/docs', '/docs/a/b']) {
    assert.ok(!routeMeta('openbin', p).noindex, p)
    assert.ok(routeMeta('openbin', p).canonical, p)
  }
  for (const p of ['/blog/new', '/blog/1/edit', '/projects/1', '/settings/usage', '/settings/plugins', '/nope']) {
    assert.ok(routeMeta('openbin', p).noindex, p)
  }
  assert.equal(routeMeta('openapk', '/blog').canonical, 'https://app.openbin.ai/blog')
})

test('shared content names its owning site, except on self-hosted installs', () => {
  assert.equal(ownedCanonical('openbin', '/blog/x', 'https://openapk.ai'), 'https://app.openbin.ai/blog/x')
  assert.equal(ownedCanonical('openapk', '/r/1', 'https://openapk.ai'), 'https://openapk.ai/r/1')
  assert.equal(ownedCanonical('openbin', '/blog/x', 'https://re.corp.test'), '/blog/x')
})
