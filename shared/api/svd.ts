// CMSIS-SVD import. An SVD file is the chip vendor's XML description of every
// peripheral and register of a microcontroller; importing one turns a whole
// firmware image's bare addresses into names.
//
// Parsed in the browser, never on the server: the server only ever receives
// the resulting MemoryMap JSON, which it validates and caps. The XML reader
// below is deliberately tiny and knows nothing about DTDs or entity
// definitions, so the classic XML attacks (external entities, entity
// expansion bombs) have nothing to act on. It is also bounded: input size,
// node count and nesting depth are all capped.

import { LIMITS, toIdent, type MemoryRegion, type MemoryRegister } from './memoryMap.ts'

export const SVD_MAX_BYTES = 32 * 1024 * 1024
const MAX_NODES = 400_000
const MAX_DEPTH = 32
/** Register arrays (<dim>) are expanded; one array is capped at this many elements. */
const MAX_DIM = 256

export class SvdError extends Error {}

type Node = { tag: string; attrs: Record<string, string>; children: Node[]; text: string }

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

function decode(s: string): string {
  if (s.indexOf('&') < 0) return s
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]+);/g, (whole, body: string) => {
    if (body[0] === '#') {
      const cp = body[1] === 'x' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10)
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    }
    // Only the five predefined entities. Anything else stays as written.
    return ENTITIES[body] ?? whole
  })
}

/**
 * Minimal XML reader: elements, attributes, text. Comments, processing
 * instructions, CDATA wrappers and any DOCTYPE are skipped. Subtrees named in
 * `skip` are jumped over without building nodes; bit-field definitions are
 * most of an SVD file and are not used here.
 */
export function parseXml(src: string, skip: ReadonlySet<string> = new Set()): Node {
  const root: Node = { tag: '#root', attrs: {}, children: [], text: '' }
  const stack: Node[] = [root]
  let nodes = 0
  let i = 0
  const n = src.length
  while (i < n) {
    const lt = src.indexOf('<', i)
    if (lt < 0) break
    if (lt > i) stack[stack.length - 1].text += src.slice(i, lt)
    if (src.startsWith('<!--', lt)) {
      const e = src.indexOf('-->', lt + 4)
      if (e < 0) break
      i = e + 3
    } else if (src.startsWith('<![CDATA[', lt)) {
      const e = src.indexOf(']]>', lt + 9)
      if (e < 0) break
      stack[stack.length - 1].text += src.slice(lt + 9, e)
      i = e + 3
    } else if (src.startsWith('<?', lt)) {
      const e = src.indexOf('?>', lt + 2)
      if (e < 0) break
      i = e + 2
    } else if (src.startsWith('<!', lt)) {
      // DOCTYPE, possibly with an internal subset in [ ... ]. Skipped whole;
      // nothing declared in it is ever used.
      const sub = src.indexOf('[', lt)
      const gt = src.indexOf('>', lt)
      if (gt < 0) break
      if (sub >= 0 && sub < gt) {
        const e = src.indexOf(']>', sub)
        if (e < 0) break
        i = e + 2
      } else i = gt + 1
    } else if (src[lt + 1] === '/') {
      const gt = src.indexOf('>', lt)
      if (gt < 0) break
      if (stack.length > 1) stack.pop()
      i = gt + 1
    } else {
      const gt = src.indexOf('>', lt)
      if (gt < 0) break
      const selfClosing = src[gt - 1] === '/'
      const inner = src.slice(lt + 1, selfClosing ? gt - 1 : gt)
      const sp = inner.search(/\s/)
      const tag = sp < 0 ? inner : inner.slice(0, sp)
      i = gt + 1
      if (!selfClosing && skip.has(tag)) {
        const close = src.indexOf(`</${tag}>`, i)
        if (close < 0) break
        i = close + tag.length + 3
        continue
      }
      if (++nodes > MAX_NODES) throw new SvdError('This file has too many elements to import.')
      const node: Node = { tag, attrs: {}, children: [], text: '' }
      if (sp >= 0) {
        const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
        let m: RegExpExecArray | null
        const rest = inner.slice(sp)
        while ((m = re.exec(rest)) !== null) node.attrs[m[1]] = decode(m[2] ?? m[3] ?? '')
      }
      stack[stack.length - 1].children.push(node)
      if (!selfClosing) {
        if (stack.length > MAX_DEPTH) throw new SvdError('This file is nested too deeply to import.')
        stack.push(node)
      }
    }
  }
  return root
}

const child = (n: Node, tag: string): Node | undefined => n.children.find((c) => c.tag === tag)
const kids = (n: Node, tag: string): Node[] => n.children.filter((c) => c.tag === tag)
const textOf = (n: Node | undefined): string => (n ? decode(n.text).replace(/\s+/g, ' ').trim() : '')

/** SVD scaledNonNegativeInteger: 0x1F, 31, #11111, with an optional k/m/g suffix. */
export function svdNumber(s: string): number | null {
  const t = s.trim().toLowerCase()
  if (t === '') return null
  let n: number
  if (/^0x[0-9a-f]+$/.test(t)) n = Number.parseInt(t.slice(2), 16)
  else if (/^#[01]+$/.test(t)) n = Number.parseInt(t.slice(1), 2)
  else {
    const m = /^(\d+)([kmgt]?)$/.exec(t)
    if (!m) return null
    n = Number.parseInt(m[1], 10) * ({ '': 1, k: 2 ** 10, m: 2 ** 20, g: 2 ** 30, t: 2 ** 40 }[m[2]] as number)
  }
  return Number.isSafeInteger(n) ? n : null
}

function widthBits(bits: number): number {
  return bits <= 8 ? 8 : bits <= 16 ? 16 : bits <= 32 ? 32 : 64
}

/** Names for the elements of a <dim> array: dimIndex "A,B,C" or "0-3", else 0..dim-1. */
function dimNames(node: Node, dim: number): string[] {
  const idx = textOf(child(node, 'dimIndex'))
  if (idx) {
    const range = /^(\d+)-(\d+)$/.exec(idx)
    if (range) {
      const from = Number.parseInt(range[1], 10)
      return Array.from({ length: dim }, (_, k) => String(from + k))
    }
    const parts = idx.split(',').map((p) => p.trim())
    if (parts.length === dim) return parts
  }
  return Array.from({ length: dim }, (_, k) => String(k))
}

function expandName(name: string, index: string): string {
  if (name.includes('[%s]')) return name.replace('[%s]', index)
  if (name.includes('%s')) return name.replace('%s', index)
  return name + index
}

/** Flatten <register> and <cluster> children into plain registers with absolute offsets. */
function collectRegisters(parent: Node, base: number, prefix: string, defaultBits: number, out: MemoryRegister[]): void {
  for (const node of parent.children) {
    if (node.tag !== 'register' && node.tag !== 'cluster') continue
    const rawName = textOf(child(node, 'name'))
    const offset = svdNumber(textOf(child(node, 'addressOffset')))
    if (!rawName || offset === null) continue
    const dim = Math.min(svdNumber(textOf(child(node, 'dim'))) ?? 0, MAX_DIM)
    const step = svdNumber(textOf(child(node, 'dimIncrement'))) ?? 0
    const names = dim > 0 ? dimNames(node, dim) : ['']
    const bits = widthBits(svdNumber(textOf(child(node, 'size'))) ?? defaultBits)
    const description = textOf(child(node, 'description')).slice(0, LIMITS.maxRegisterDescription) || null
    for (let k = 0; k < names.length; k++) {
      const name = prefix + (dim > 0 ? expandName(rawName, names[k]) : rawName)
      const at = base + offset + k * step
      if (node.tag === 'cluster') {
        collectRegisters(node, at, name + '_', bits, out)
      } else {
        out.push({ name, offset: at, sizeBits: bits, description })
      }
      // Stop well past the per-region limit; the caller reports the overflow.
      if (out.length > LIMITS.maxRegistersPerRegion * 2) return
    }
  }
}

export type SvdPeripheral = MemoryRegion

export type SvdImport = {
  device: string
  /** Sorted by address, non-overlapping, names unique: ready to save or to filter. */
  peripherals: SvdPeripheral[]
  /** Human-readable notes about what was adjusted or left out. */
  notes: string[]
}

/** Parse SVD text into regions. Throws SvdError with a message fit for the user. */
export function parseSvd(src: string): SvdImport {
  if (src.length > SVD_MAX_BYTES) throw new SvdError('This file is larger than 32 MB.')
  const root = parseXml(src, new Set(['fields', 'enumeratedValues', 'interrupt']))
  const device = child(root, 'device')
  const list = device && child(device, 'peripherals')
  if (!device || !list) throw new SvdError('This does not look like an SVD file: no <device> with <peripherals>.')

  const deviceBits = svdNumber(textOf(child(device, 'size'))) ?? svdNumber(textOf(child(device, 'width'))) ?? 32
  const byName = new Map<string, Node>()
  for (const p of kids(list, 'peripheral')) byName.set(textOf(child(p, 'name')), p)

  const notes: string[] = []
  const built: { region: MemoryRegion; start: number }[] = []
  for (const p of kids(list, 'peripheral')) {
    const rawName = textOf(child(p, 'name'))
    const base = svdNumber(textOf(child(p, 'baseAddress')))
    if (!rawName || base === null) continue
    // derivedFrom: same register layout as another peripheral at a new base.
    const parent = p.attrs.derivedFrom ? byName.get(p.attrs.derivedFrom) : undefined
    const regsNode = child(p, 'registers') ?? (parent && child(parent, 'registers'))
    const bits = svdNumber(textOf(child(p, 'size'))) ?? (parent ? svdNumber(textOf(child(parent, 'size'))) : null) ?? deviceBits

    let registers: MemoryRegister[] = []
    if (regsNode) collectRegisters(regsNode, 0, '', bits, registers)
    // Clean names, drop duplicates (first wins), keep address order.
    const seen = new Set<string>()
    registers = registers
      .map((g) => ({ ...g, name: toIdent(g.name) }))
      .filter((g) => (seen.has(g.name.toLowerCase()) ? false : (seen.add(g.name.toLowerCase()), true)))
      .sort((a, b) => a.offset - b.offset)
    if (registers.length > LIMITS.maxRegistersPerRegion) {
      notes.push(`${rawName}: kept the first ${LIMITS.maxRegistersPerRegion} of ${registers.length} registers.`)
      registers = registers.slice(0, LIMITS.maxRegistersPerRegion)
    }

    // Size: the declared address blocks, else the extent of the registers.
    let size = 0
    for (const blk of [...kids(p, 'addressBlock'), ...(parent && kids(p, 'addressBlock').length === 0 ? kids(parent, 'addressBlock') : [])]) {
      const o = svdNumber(textOf(child(blk, 'offset'))) ?? 0
      const s = svdNumber(textOf(child(blk, 'size'))) ?? 0
      size = Math.max(size, o + s)
    }
    for (const g of registers) size = Math.max(size, g.offset + g.sizeBits / 8)
    if (size <= 0) size = 0x400
    size = Math.min(size, LIMITS.maxRegionSize)

    const description = (textOf(child(p, 'description')) || (parent ? textOf(child(parent, 'description')) : ''))
      .slice(0, LIMITS.maxRegionDescription) || null
    built.push({
      start: base,
      region: {
        name: toIdent(rawName),
        start: '0x' + base.toString(16),
        size,
        kind: 'peripheral',
        perms: 'rw-',
        description,
        registers,
      },
    })
  }
  if (built.length === 0) throw new SvdError('No peripherals with a base address were found in this file.')

  // Vendors do describe overlapping peripherals (two functions sharing one
  // address range). A memory map cannot: shrink the earlier region where the
  // later one starts inside it, and merge a region that starts at the same
  // address into the one already kept.
  built.sort((a, b) => a.start - b.start)
  const kept: { region: MemoryRegion; start: number }[] = []
  const names = new Set<string>()
  for (const cur of built) {
    const prev = kept[kept.length - 1]
    if (prev && cur.start === prev.start) {
      // Same base address (Nordic's CLOCK and POWER, a UART and its DMA
      // variant): fold in the registers at offsets the kept one leaves free.
      const taken = new Set(prev.region.registers.map((g) => g.offset))
      const used = new Set(prev.region.registers.map((g) => g.name.toLowerCase()))
      let added = 0
      for (const g of cur.region.registers) {
        if (taken.has(g.offset) || used.has(g.name.toLowerCase())) continue
        if (prev.region.registers.length >= LIMITS.maxRegistersPerRegion) break
        prev.region.registers.push(g)
        taken.add(g.offset)
        used.add(g.name.toLowerCase())
        added++
      }
      prev.region.registers.sort((a, b) => a.offset - b.offset)
      prev.region.size = Math.max(prev.region.size, cur.region.size)
      notes.push(`${cur.region.name}: shares its address with ${prev.region.name}, ` +
        (added > 0 ? `${added} of its registers were added there.` : 'nothing new to add.'))
      continue
    }
    if (prev && prev.start + prev.region.size > cur.start) {
      const newSize = cur.start - prev.start
      prev.region.size = newSize
      const before = prev.region.registers.length
      prev.region.registers = prev.region.registers.filter((g) => g.offset + g.sizeBits / 8 <= newSize)
      notes.push(`${prev.region.name}: shortened so it does not overlap ${cur.region.name}` +
        (before !== prev.region.registers.length ? `, ${before - prev.region.registers.length} registers dropped.` : '.'))
    }
    let name = cur.region.name
    for (let k = 2; names.has(name.toLowerCase()); k++) name = toIdent(`${cur.region.name.slice(0, 60)}_${k}`)
    names.add(name.toLowerCase())
    cur.region.name = name
    kept.push(cur)
  }

  return {
    device: textOf(child(device, 'name')).slice(0, 80) || 'device',
    peripherals: kept.map((k) => k.region),
    notes: notes.slice(0, 50),
  }
}
