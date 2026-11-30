// Run: node --experimental-strip-types --test shared/api/svd.test.ts

import test from 'node:test'
import assert from 'node:assert'
import { parseSvd, parseXml, svdNumber, SvdError } from './svd.ts'
import { validateMemoryMap } from './memoryMap.ts'

const SVD = `<?xml version="1.0" encoding="utf-8"?>
<!-- vendor header -->
<device schemaVersion="1.1">
  <name>TESTMCU</name>
  <size>32</size>
  <peripherals>
    <peripheral>
      <name>TIM2</name>
      <description>General purpose &amp; timer</description>
      <baseAddress>0x40000000</baseAddress>
      <addressBlock><offset>0x0</offset><size>0x400</size><usage>registers</usage></addressBlock>
      <interrupt><name>TIM2</name><value>28</value></interrupt>
      <registers>
        <register>
          <name>CR1</name><description>control register 1</description>
          <addressOffset>0x0</addressOffset><size>0x20</size>
          <fields><field><name>CEN</name><bitOffset>0</bitOffset><bitWidth>1</bitWidth></field></fields>
        </register>
        <register><name>CCR%s</name><addressOffset>0x34</addressOffset><dim>4</dim><dimIncrement>4</dimIncrement><dimIndex>1-4</dimIndex></register>
        <cluster>
          <name>CH[%s]</name><addressOffset>0x100</addressOffset><dim>2</dim><dimIncrement>0x10</dimIncrement>
          <register><name>CFG</name><addressOffset>0x4</addressOffset><size>16</size></register>
        </cluster>
      </registers>
    </peripheral>
    <peripheral derivedFrom="TIM2">
      <name>TIM3</name>
      <baseAddress>0x40000400</baseAddress>
    </peripheral>
    <peripheral>
      <name>USB-FS</name>
      <baseAddress>0x40005C00</baseAddress>
      <addressBlock><offset>0</offset><size>0x800</size></addressBlock>
      <registers><register><name>EP0R</name><addressOffset>0</addressOffset></register><register><name>FAR</name><addressOffset>0x7fc</addressOffset></register></registers>
    </peripheral>
    <peripheral>
      <name>CAN</name>
      <baseAddress>0x40006000</baseAddress>
      <registers><register><name>MCR</name><addressOffset>0</addressOffset></register></registers>
    </peripheral>
    <peripheral>
      <name>CAN_ALT</name>
      <baseAddress>0x40006000</baseAddress>
      <registers>
        <register><name>MCR</name><addressOffset>0</addressOffset></register>
        <register><name>ALT_ONLY</name><addressOffset>0x10</addressOffset></register>
      </registers>
    </peripheral>
  </peripherals>
</device>`

test('parses peripherals, register arrays, clusters and derivedFrom', () => {
  const out = parseSvd(SVD)
  assert.equal(out.device, 'TESTMCU')
  assert.deepEqual(out.peripherals.map((p) => p.name), ['TIM2', 'TIM3', 'USB_FS', 'CAN'])

  const tim2 = out.peripherals[0]
  assert.equal(tim2.start, '0x40000000')
  assert.equal(tim2.size, 0x400)
  assert.equal(tim2.description, 'General purpose & timer')
  assert.deepEqual(tim2.registers.map((g) => [g.name, g.offset, g.sizeBits]), [
    ['CR1', 0, 32],
    ['CCR1', 0x34, 32], ['CCR2', 0x38, 32], ['CCR3', 0x3c, 32], ['CCR4', 0x40, 32],
    ['CH0_CFG', 0x104, 16], ['CH1_CFG', 0x114, 16],
  ])
  // Derived peripheral inherits the layout and the address block.
  assert.equal(out.peripherals[1].size, 0x400)
  assert.equal(out.peripherals[1].registers.length, 7)
})

test('overlaps are resolved so the result always saves', () => {
  const out = parseSvd(SVD)
  const usb = out.peripherals.find((p) => p.name === 'USB_FS')!
  // USB declared 0x800 bytes but CAN starts 0x400 in: shortened, far register dropped.
  assert.equal(usb.size, 0x400)
  assert.deepEqual(usb.registers.map((g) => g.name), ['EP0R'])
  assert.ok(out.notes.some((n) => /USB_FS: shortened/.test(n)))
  // Same base address as CAN: merged, taking only the offset CAN leaves free.
  const can = out.peripherals.find((p) => p.name === 'CAN')!
  assert.deepEqual(can.registers.map((g) => [g.name, g.offset]), [['MCR', 0], ['ALT_ONLY', 0x10]])
  assert.ok(out.notes.some((n) => /CAN_ALT: shares its address with CAN, 1 of its registers/.test(n)))
  assert.deepEqual(validateMemoryMap({ regions: out.peripherals }), [])
})

test('entity tricks have nothing to act on', () => {
  const bomb = `<?xml version="1.0"?>
<!DOCTYPE device [
  <!ENTITY a "aaaaaaaaaa">
  <!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">
  <!ENTITY xxe SYSTEM "file:///etc/passwd">
]>
<device><name>&b;&xxe;</name><peripherals>
  <peripheral><name>P</name><baseAddress>0x1000</baseAddress></peripheral>
</peripherals></device>`
  const out = parseSvd(bomb)
  // Custom entities are never defined, so they stay as literal text.
  assert.equal(out.device, '&b;&xxe;')
  assert.equal(out.peripherals.length, 1)
})

test('rejects things that are not SVD, and bounds nesting', () => {
  assert.throws(() => parseSvd('<html><body>hi</body></html>'), SvdError)
  assert.throws(() => parseSvd('<device><peripherals></peripherals></device>'), SvdError)
  assert.throws(() => parseXml('<a>'.repeat(100)), SvdError)
  // Truncated input, cut at every position: never hangs, and either yields
  // what was readable or fails with our own error type.
  for (let cut = 0; cut < SVD.length; cut += 7) {
    try { parseSvd(SVD.slice(0, cut)) } catch (e) { assert.ok(e instanceof SvdError, String(e)) }
  }
})

test('svdNumber', () => {
  assert.equal(svdNumber('0x1F'), 31)
  assert.equal(svdNumber('#101'), 5)
  assert.equal(svdNumber('4k'), 4096)
  assert.equal(svdNumber('32'), 32)
  assert.equal(svdNumber('nope'), null)
})
