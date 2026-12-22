// Run: node --experimental-strip-types --test shared/api/mdFormat.test.ts

import test from 'node:test'
import assert from 'node:assert'
import { altFromFilename, codeBlock, link, prefixLines, replaceToken, wrap } from './mdFormat.ts'

const at = (value: string, start: number, end = start) => ({ value, start, end })

test('bold wraps the selection and keeps it selected', () => {
  const r = wrap(at('a word here', 2, 6), '**')
  assert.equal(r.value, 'a **word** here')
  assert.equal(r.value.slice(r.start, r.end), 'word')
})

test('bold toggles off when already wrapped', () => {
  const r = wrap(at('a **word** here', 4, 8), '**')
  assert.equal(r.value, 'a word here')
  assert.equal(r.value.slice(r.start, r.end), 'word')
})

test('wrap with no selection inserts a selected placeholder', () => {
  const r = wrap(at('ab', 1), '`', '`', 'code')
  assert.equal(r.value, 'a`code`b')
  assert.equal(r.value.slice(r.start, r.end), 'code')
})

test('heading prefix applies to every touched line and toggles off', () => {
  const on = prefixLines(at('one\ntwo\nthree', 1, 5), '## ')
  assert.equal(on.value, '## one\n## two\nthree')
  const off = prefixLines(at(on.value, 0, on.value.indexOf('\nthree')), '## ')
  assert.equal(off.value, 'one\ntwo\nthree')
})

test('numbered list counts up', () => {
  assert.equal(prefixLines(at('a\nb\nc', 0, 5), '1. ').value, '1. a\n2. b\n3. c')
})

test('link selects the url for pasting', () => {
  const r = link(at('see docs', 4, 8))
  assert.equal(r.value, 'see [docs](https://)')
  assert.equal(r.value.slice(r.start, r.end), 'https://')
})

test('code block lands on its own lines', () => {
  const r = codeBlock(at('xy', 1, 1))
  assert.equal(r.value, 'x\n```\ncode\n```\ny')
  assert.equal(r.value.slice(r.start, r.end), 'code')
})

test('upload placeholder is swapped for the final image', () => {
  assert.equal(replaceToken('a ![Uploading x…](uploading-1) b', '![Uploading x…](uploading-1)', '![x](/img)'), 'a ![x](/img) b')
  assert.equal(replaceToken('untouched', 'missing', 'x'), 'untouched')
})

test('alt text drops the extension and brackets', () => {
  assert.equal(altFromFilename('Screenshot [1].png'), 'Screenshot 1')
  assert.equal(altFromFilename('.png'), 'image')
})
