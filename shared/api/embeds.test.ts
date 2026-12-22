// Run: node --experimental-strip-types --test shared/api/embeds.test.ts

import test from 'node:test'
import assert from 'node:assert'
import { EMBED_HOSTS, embedForLink, embedForText } from './embeds.ts'

const id = '3f2b8c1e-1234-4abc-9def-0123456789ab'

test('bare project and report links unfurl', () => {
  const u = `https://app.openbin.ai/public/projects/${id}`
  assert.deepEqual(embedForLink(u, u, EMBED_HOSTS), { kind: 'project', id, href: u })
  const v = `https://app.openbin.ai/projects/${id}/overview`
  assert.equal(embedForLink(v, v, EMBED_HOSTS)?.kind, 'project')
  const r = `https://openbin.ai/community/reports/${id}`
  assert.equal(embedForLink(r, r, EMBED_HOSTS)?.kind, 'report')
})

test('named links, foreign hosts and odd schemes stay links', () => {
  const u = `https://app.openbin.ai/public/projects/${id}`
  assert.equal(embedForLink(u, 'my project', EMBED_HOSTS), null)
  const evil = `https://evil.example/public/projects/${id}`
  assert.equal(embedForLink(evil, evil, EMBED_HOSTS), null)
  const js = 'javascript:alert(1)'
  assert.equal(embedForLink(js, js, EMBED_HOSTS), null)
  const other = 'https://app.openbin.ai/blog/x'
  assert.equal(embedForLink(other, other, EMBED_HOSTS), null)
})

test('a lone sha256 becomes a hash chip', () => {
  const h = 'A'.repeat(64)
  assert.deepEqual(embedForText(h), { kind: 'hash', sha256: 'a'.repeat(64) })
  assert.deepEqual(embedForText(`sha256:${'b'.repeat(64)}`), { kind: 'hash', sha256: 'b'.repeat(64) })
  assert.equal(embedForText('a'.repeat(63)), null)
  assert.equal(embedForText(`see ${'a'.repeat(64)}`), null)
})
