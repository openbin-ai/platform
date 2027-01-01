// Run: node --experimental-strip-types --test shared/api/scrollSync.test.ts

import test from 'node:test'
import assert from 'node:assert'
import { interpolate, locateLine, rehypeBlockLines, syncedScrollTop } from './scrollSync.ts'

test('block lines skip text and raw html, and tolerate generated blocks', () => {
  let got: number[] = []
  const at = (type: string, line?: number) => ({ type, position: line ? { start: { line } } : undefined })
  rehypeBlockLines((l) => { got = l })({
    children: [at('element', 1), at('text'), at('raw', 3), at('element', 5), at('element')],
  })
  assert.deepEqual(got, [1, 5, 5])
})

test('interpolate maps through the points and clamps outside them', () => {
  assert.equal(interpolate([0, 10, 20], [0, 100, 110], 5), 50)
  assert.equal(interpolate([0, 10, 20], [0, 100, 110], 15), 105)
  assert.equal(interpolate([0, 10], [0, 100], 99), 100)
  assert.equal(interpolate([0, 10, 10, 20], [0, 40, 60, 80], 15), 70)
})

test('both panes reach the start and the end together', () => {
  const pv = { clientHeight: 200, scrollHeight: 5000 }
  const ed = (scrollTop: number) => ({ scrollTop, clientHeight: 200, scrollHeight: 1000 })
  assert.equal(syncedScrollTop(ed(0), pv, [10, 500], [30, 4000]), 0)
  assert.equal(syncedScrollTop(ed(800), pv, [10, 500], [30, 4000]), 4800)
})

test('locateLine finds the block and the position inside it', () => {
  assert.deepEqual(locateLine([1, 3, 9], 6, 12), { index: 1, fraction: 0.5 })
  assert.deepEqual(locateLine([1, 3, 9], 11, 12), { index: 2, fraction: 0.5 })
  assert.equal(locateLine([4], 2, 10), null)
})
