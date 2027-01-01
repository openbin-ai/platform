import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceRenamer, type RenameEntry } from './sourceRenames.ts'

const r = (original: string, suggested: string, sourcePath: string | null = null, extra: Partial<RenameEntry> = {}): RenameEntry =>
  ({ id: original + sourcePath, original, suggested, sourcePath, scope: 'symbol', status: 'APPLIED', ...extra })

// The same cases as ContentRenamerTest.java: the two must agree.
test('a file rename stays in its file and beats a project-wide one', () => {
  const x = sourceRenamer([r('a', 'everywhere'), r('a', 'UserManager', 'file:p/X.java')])
  assert.equal(x.apply('p/X.java', 'a.b(a);'), 'UserManager.b(UserManager);')
  assert.equal(x.apply('p/Y.java', 'a.b(a);'), 'everywhere.b(everywhere);')
})

test('an untagged path is informational, so the rename is project-wide', () => {
  assert.equal(sourceRenamer([r('Foo', 'Bar', 'p/X.java')]).apply('p/Y.java', 'Foo'), 'Bar')
})

test('string and char literals are left alone', () => {
  const x = sourceRenamer([r('a', 'key')])
  assert.equal(x.apply('X.java', `put("a", 'a', a, "\\"a"); // don't a`), `put("a", 'a', key, "\\"a"); // don't key`)
  assert.equal(x.apply('m.xml', '<x n="a"/>'), '<x n="key"/>')
})

test('package and import lines only take project-wide renames', () => {
  const src = 'package a.b;\nimport a.C;\na x;'
  assert.equal(sourceRenamer([r('a', 'z', 'file:X.java')]).apply('X.java', src), 'package a.b;\nimport a.C;\nz x;')
  assert.equal(sourceRenamer([r('C', 'Login')]).apply('X.java', src), 'package a.b;\nimport a.Login;\na x;')
})

test('chains and swaps resolve in one pass; $ and longer names are whole identifiers', () => {
  assert.equal(sourceRenamer([r('a', 'b'), r('b', 'a')]).apply('X.java', 'a b ab a$1'), 'b a ab a$1')
  assert.equal(sourceRenamer([r('$fn', 'load')]).apply('X.java', '$fn()'), 'load()')
})

test('suggestions and BIN variable rows do not apply', () => {
  const x = sourceRenamer([r('a', 'x', null, { status: 'SUGGESTED' }), r('b', 'y', 'function:f', { scope: 'variable' })])
  assert.equal(x.empty, true)
  assert.equal(x.apply('X.java', 'a b'), 'a b')
})

test('sourceOf finds the row behind a displayed name', () => {
  const x = sourceRenamer([r('a', 'Login', 'file:X.java'), r('a', 'Other')])
  assert.equal(x.sourceOf('X.java', 'Login')?.sourcePath, 'file:X.java')
  assert.equal(x.sourceOf('X.java', 'Other'), null)
  assert.equal(x.sourceOf('Y.java', 'Other')?.original, 'a')
})
