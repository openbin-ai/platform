// Run: node --experimental-strip-types --test shared/api/memoryMap.test.ts

import test from 'node:test'
import assert from 'node:assert'
import {
  buildIndex, describeHit, findReferences, labelRegisters, lookup, parseAddr, parseSize,
  toIdent, validateMemoryMap, LIMITS, type MemoryMap,
} from './memoryMap.ts'

const MAP: MemoryMap = {
  source: 'test',
  regions: [
    {
      name: 'RCC', start: '0x40021000', size: 0x400, kind: 'peripheral', perms: 'rw-',
      registers: [
        { name: 'CR', offset: 0, sizeBits: 32 },
        { name: 'APB2ENR', offset: 0x18, sizeBits: 32 },
      ],
    },
    { name: 'SRAM', start: '0x20000000', size: 0x5000, kind: 'ram', perms: 'rw-', registers: [] },
  ],
}

test('lookup finds the region and the covering register', () => {
  const ix = buildIndex(MAP)
  const exact = lookup(ix, 0x40021018n)!
  assert.equal(describeHit(exact), 'RCC.APB2ENR')
  assert.equal(describeHit(lookup(ix, 0x40021019n)!), 'RCC.APB2ENR+1')
  assert.equal(describeHit(lookup(ix, 0x40021004n)!), 'RCC+0x4')
  assert.equal(describeHit(lookup(ix, 0x20000010n)!), 'SRAM+0x10')
  // Edges: last byte is inside, one past the end is not, below the first region is not.
  assert.ok(lookup(ix, 0x400213ffn))
  assert.equal(lookup(ix, 0x40021400n), null)
  assert.equal(lookup(ix, 0x1000n), null)
  assert.equal(lookup(ix, 0x30000000n), null)
})

test('addresses above 2^53 keep full precision', () => {
  const ix = buildIndex({ regions: [{ name: 'HI', start: '0xffffffffffff0000', size: 0x100, kind: 'other', perms: 'rw-', registers: [] }] })
  assert.ok(lookup(ix, 0xffffffffffff00ffn))
  assert.equal(lookup(ix, 0xffffffffffff0100n), null)
  assert.equal(parseAddr('0xffffffffffff0001'), 0xffffffffffff0001n)
  assert.equal(parseAddr('40021000'), 0x40021000n)
  assert.equal(parseAddr('0x1ffffffffffffffff'), null)
  assert.equal(parseAddr('zz'), null)
})

test('findReferences picks up every way Ghidra spells an absolute address', () => {
  const fns = [
    { name: 'init_clocks', decompiled: 'void init_clocks(void)\n{\n  _DAT_40021018 = _DAT_40021018 | 4;\n  uRam20000010 = 0;\n  *(uint *)0x40021000 = 1;\n  return;\n}\n' },
    { name: 'other', decompiled: 'int other(int x)\n{\n  return x & 0xff + 0x1234 + DAT_08001000;\n}\n' },
    { name: 'thunk', decompiled: null },
  ]
  const { refs, truncated } = findReferences(fns, buildIndex(MAP))
  assert.equal(truncated, false)
  assert.deepEqual(refs.map((r) => [r.fn, r.line, r.label, r.constant]), [
    ['init_clocks', 3, 'RCC.APB2ENR', false],
    ['init_clocks', 3, 'RCC.APB2ENR', false],
    ['init_clocks', 4, 'SRAM+0x10', false],
    ['init_clocks', 5, 'RCC.CR', true],
  ])
  assert.equal(refs[0].text, '_DAT_40021018 = _DAT_40021018 | 4;')
  assert.equal(refs[0].addr, '0x40021018')
})

test('findReferences stops at the cap and says so', () => {
  const body = Array.from({ length: 50 }, () => '  _DAT_40021000 = 1;').join('\n')
  const { refs, truncated } = findReferences([{ name: 'f', decompiled: body }], buildIndex(MAP), 10)
  assert.equal(refs.length, 10)
  assert.equal(truncated, true)
})

test('labelRegisters renames only whole-register globals', () => {
  const ix = buildIndex(MAP)
  assert.equal(labelRegisters('_DAT_40021018 = _DAT_40021018 | 4;', ix), 'RCC.APB2ENR = RCC.APB2ENR | 4;')
  // Mid-register, register-less RAM, bare constants and unrelated names are untouched.
  for (const s of ['_DAT_40021019 = 0;', 'uRam20000010 = 0;', '*(uint *)0x40021018 = 1;', 'DAT_08001000 = 2;', 'my_DAT_40021018x']) {
    assert.equal(labelRegisters(s, ix), s)
  }
  assert.equal(labelRegisters('x', buildIndex({ regions: [] })), 'x')
})

test('validateMemoryMap reports what the server would reject', () => {
  assert.deepEqual(validateMemoryMap(MAP), [])
  const bad: MemoryMap = {
    regions: [
      { name: 'A', start: '0x1000', size: 0x100, kind: 'other', perms: 'rw-', registers: [{ name: 'R', offset: 0xfe, sizeBits: 32 }] },
      { name: 'B', start: '0x10ff', size: 0x10, kind: 'other', perms: 'rw-', registers: [] },
      { name: 'no good', start: '0x9000', size: 4, kind: 'other', perms: 'rw-', registers: [] },
      { name: 'BIG', start: '0x0', size: LIMITS.maxRegionSize + 1, kind: 'other', perms: 'rw-', registers: [] },
    ],
  }
  const errs = validateMemoryMap(bad).join('\n')
  assert.match(errs, /A\.R: lies outside the region/)
  assert.match(errs, /Regions A and B overlap/)
  assert.match(errs, /"no good" is not a valid name/)
  assert.match(errs, /BIG: size must be between/)
})

test('helpers', () => {
  assert.equal(parseSize('0x400'), 1024)
  assert.equal(parseSize('64K'), 65536)
  assert.equal(parseSize('1m'), 1048576)
  assert.equal(parseSize('abc'), null)
  assert.equal(toIdent('USB OTG-FS'), 'USB_OTG_FS')
  assert.equal(toIdent('3DES'), '_3DES')
})
