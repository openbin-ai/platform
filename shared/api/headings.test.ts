// Run: node --experimental-strip-types --test shared/api/headings.test.ts

import test from 'node:test'
import assert from 'node:assert'
import { createSlugger, extractToc, headingSlug } from './headings.ts'

test('slugs are github-style', () => {
  assert.equal(headingSlug('Unpacking the Loader: Stage 2!'), 'unpacking-the-loader-stage-2')
  assert.equal(headingSlug('???'), 'section')
})

test('repeats are numbered', () => {
  const s = createSlugger()
  assert.deepEqual([s('Setup'), s('Setup'), s('Setup')], ['setup', 'setup-1', 'setup-2'])
})

test('toc keeps h2/h3, skips code fences, and shares dedupe with h1/h4', () => {
  const md = [
    '# Intro', '## Intro', '```', '## not a heading', '```',
    '### The `decrypt` routine', '#### Deep', '## [Links](http://x) here',
  ].join('\n')
  assert.deepEqual(extractToc(md), [
    { depth: 2, text: 'Intro', id: 'intro-1' },
    { depth: 3, text: 'The decrypt routine', id: 'the-decrypt-routine' },
    { depth: 2, text: 'Links here', id: 'links-here' },
  ])
})
