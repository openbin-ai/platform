// Project memory map: user-defined regions (peripherals, RAM, ROM) that a
// firmware image talks to but does not contain. The decompiler leaves such
// accesses as bare addresses (`_DAT_40021018`, `uRam20000010`,
// `*(uint *)0x40021018`); with a map the workspace can list every reference
// into a region and show register names instead.
//
// This is a display layer over the analysis, like renames: nothing here
// re-runs the decompiler. GET/PUT/DELETE /api/projects/{id}/memory-map.
//
// Addresses are 64-bit, so they travel as hex strings and are handled as
// BigInt. Sizes and offsets are capped at 4 GiB and stay plain numbers.

export type RegionKind = 'peripheral' | 'ram' | 'rom' | 'other'

export type MemoryRegister = {
  name: string
  /** Byte offset from the region start. */
  offset: number
  sizeBits: number
  description?: string | null
}

export type MemoryRegion = {
  name: string
  /** Hex string, e.g. "0x40021000". */
  start: string
  /** Bytes. */
  size: number
  kind: RegionKind
  /** "rw-", "r-x", ... */
  perms: string
  description?: string | null
  registers: MemoryRegister[]
}

export type MemoryMap = { regions: MemoryRegion[]; source?: string | null }

export const EMPTY_MAP: MemoryMap = { regions: [], source: null }

// Mirrors MemoryMapValidator.java. The server is the authority; these exist
// so the editor can refuse early with a useful message instead of a 400.
export const LIMITS = {
  maxRegions: 512,
  maxRegistersPerRegion: 2048,
  maxRegistersTotal: 8192,
  maxRegionSize: 2 ** 32,
  maxName: 64,
  maxRegionDescription: 200,
  maxRegisterDescription: 120,
} as const

const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const HEX = /^0[xX][0-9a-fA-F]{1,16}$/
const ADDRESS_SPACE = 1n << 64n

/** "0x40021000" (or bare hex digits) to BigInt; null when it is not a hex address. */
export function parseAddr(s: string): bigint | null {
  const t = s.trim()
  const body = /^0[xX]/.test(t) ? t.slice(2) : t
  if (!/^[0-9a-fA-F]{1,16}$/.test(body)) return null
  return BigInt('0x' + body)
}

/** Lowercase hex, zero-padded to at least 8 digits: 0x40021000. */
export function fmtAddr(a: bigint): string {
  return '0x' + a.toString(16).padStart(8, '0')
}

/** Accepts "0x400", "1024", "1k", "64K", "1M": sizes as people type them. */
export function parseSize(s: string): number | null {
  const t = s.trim().toLowerCase()
  let n: number
  if (/^0x[0-9a-f]+$/.test(t)) n = Number.parseInt(t.slice(2), 16)
  else if (/^\d+$/.test(t)) n = Number.parseInt(t, 10)
  else if (/^\d+k(b|ib)?$/.test(t)) n = Number.parseInt(t, 10) * 1024
  else if (/^\d+m(b|ib)?$/.test(t)) n = Number.parseInt(t, 10) * 1024 * 1024
  else if (/^\d+g(b|ib)?$/.test(t)) n = Number.parseInt(t, 10) * 1024 * 1024 * 1024
  else return null
  return Number.isSafeInteger(n) ? n : null
}

/** Turn arbitrary text into a legal region/register name. */
export function toIdent(s: string): string {
  let t = s.trim().replace(/[^A-Za-z0-9_]/g, '_')
  if (t === '' || /^[0-9]/.test(t)) t = '_' + t
  return t.slice(0, LIMITS.maxName)
}

/** Problems that would make the server reject the map. Empty means it should save. */
export function validateMemoryMap(map: MemoryMap): string[] {
  const errors: string[] = []
  if (map.regions.length > LIMITS.maxRegions) {
    errors.push(`Too many regions: ${map.regions.length} (limit ${LIMITS.maxRegions}).`)
  }
  const names = new Set<string>()
  const spans: { name: string; start: bigint; end: bigint }[] = []
  let registers = 0
  for (const r of map.regions) {
    if (!IDENT.test(r.name)) {
      errors.push(`"${r.name.slice(0, 40)}" is not a valid name: use letters, digits and underscores, starting with a letter.`)
      continue
    }
    if (names.has(r.name.toLowerCase())) errors.push(`Two regions are named ${r.name}.`)
    names.add(r.name.toLowerCase())
    const start = HEX.test(r.start) ? parseAddr(r.start) : null
    if (start === null) { errors.push(`${r.name}: start must be a hex address like 0x40000000.`); continue }
    if (!Number.isInteger(r.size) || r.size < 1 || r.size > LIMITS.maxRegionSize) {
      errors.push(`${r.name}: size must be between 1 byte and 4 GiB.`); continue
    }
    const end = start + BigInt(r.size)
    if (end > ADDRESS_SPACE) { errors.push(`${r.name}: extends past the end of the address space.`); continue }
    spans.push({ name: r.name, start, end })
    if (r.registers.length > LIMITS.maxRegistersPerRegion) {
      errors.push(`${r.name}: too many registers: ${r.registers.length} (limit ${LIMITS.maxRegistersPerRegion} per region).`)
    }
    registers += r.registers.length
    const regNames = new Set<string>()
    for (const g of r.registers) {
      if (!IDENT.test(g.name)) { errors.push(`${r.name}: "${g.name.slice(0, 40)}" is not a valid register name.`); continue }
      if (regNames.has(g.name.toLowerCase())) errors.push(`${r.name}: two registers are named ${g.name}.`)
      regNames.add(g.name.toLowerCase())
      if (![8, 16, 32, 64].includes(g.sizeBits)) errors.push(`${r.name}.${g.name}: width must be 8, 16, 32 or 64 bits.`)
      else if (!Number.isInteger(g.offset) || g.offset < 0 || g.offset > r.size - g.sizeBits / 8) {
        errors.push(`${r.name}.${g.name}: lies outside the region.`)
      }
    }
    if (errors.length > 20) break
  }
  if (registers > LIMITS.maxRegistersTotal) {
    errors.push(`Too many registers in total: ${registers} (limit ${LIMITS.maxRegistersTotal}).`)
  }
  spans.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
  for (let i = 1; i < spans.length; i++) {
    if (spans[i - 1].end > spans[i].start) {
      errors.push(`Regions ${spans[i - 1].name} and ${spans[i].name} overlap.`)
    }
  }
  return errors.slice(0, 20)
}

// ---- lookup -----------------------------------------------------------------

type IndexedRegion = { region: MemoryRegion; start: bigint; end: bigint; byOffset: MemoryRegister[] }

/** Regions sorted by start for binary search. Build once per map. */
export type MemoryIndex = { regions: IndexedRegion[] }

export function buildIndex(map: MemoryMap): MemoryIndex {
  const regions: IndexedRegion[] = []
  for (const region of map.regions) {
    const start = parseAddr(region.start)
    if (start === null || !(region.size >= 1)) continue
    regions.push({
      region,
      start,
      end: start + BigInt(region.size),
      byOffset: [...region.registers].sort((a, b) => a.offset - b.offset),
    })
  }
  regions.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
  return { regions }
}

export type MemoryHit = {
  region: MemoryRegion
  /** Byte offset of the address inside the region. */
  offset: number
  /** The register covering the address, if any. */
  register: MemoryRegister | null
  /** Byte offset of the address inside that register (0 = its first byte). */
  registerDelta: number
}

export function lookup(index: MemoryIndex, addr: bigint): MemoryHit | null {
  const rs = index.regions
  let lo = 0, hi = rs.length - 1, found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (rs[mid].start <= addr) { found = mid; lo = mid + 1 } else hi = mid - 1
  }
  if (found < 0 || addr >= rs[found].end) return null
  const r = rs[found]
  const offset = Number(addr - r.start)
  // Last register starting at or before the offset, then check it covers it.
  const regs = r.byOffset
  let a = 0, b = regs.length - 1, at = -1
  while (a <= b) {
    const mid = (a + b) >> 1
    if (regs[mid].offset <= offset) { at = mid; a = mid + 1 } else b = mid - 1
  }
  const reg = at >= 0 && offset < regs[at].offset + regs[at].sizeBits / 8 ? regs[at] : null
  return { region: r.region, offset, register: reg, registerDelta: reg ? offset - reg.offset : 0 }
}

/** "RCC.APB2ENR", "RCC.APB2ENR+1" or "RCC+0x18": how a hit reads in a list. */
export function describeHit(hit: MemoryHit): string {
  if (hit.register) {
    return `${hit.region.name}.${hit.register.name}${hit.registerDelta ? `+${hit.registerDelta}` : ''}`
  }
  return `${hit.region.name}+0x${hit.offset.toString(16)}`
}

// ---- scanning pseudocode ----------------------------------------------------

// Two shapes an absolute address takes in Ghidra's C output:
//   group 1: a raw constant, 0x40021018. At least 5 digits, so loop bounds
//            and bit masks are not mistaken for addresses.
//   group 3: a generated global name whose suffix is the address:
//            DAT_40021018, _DAT_40021018, PTR_DAT_..., uRam40021018, pcRam...
const ADDRESS_TOKEN = /\b(?:0x([0-9a-fA-F]{5,16})|((?:_?(?:DAT|PTR)_|[a-z]{1,4}Ram)([0-9a-fA-F]{6,16})))\b/g

export type MemoryRef = {
  fn: string
  /** 1-based line in the function's pseudocode. */
  line: number
  addr: string
  regionName: string
  /** describeHit() of the address. */
  label: string
  /** The trimmed source line, clipped, for the references list. */
  text: string
  /** true = a bare constant, which may be a plain number rather than an address. */
  constant: boolean
}

export type ScanResult = { refs: MemoryRef[]; truncated: boolean }

/**
 * Every place the pseudocode mentions an address inside a mapped region.
 * Bounded by `cap` so a huge firmware image cannot produce an unbounded list
 * in the browser; `truncated` says the cap was hit.
 */
export function findReferences(
  functions: ReadonlyArray<{ name: string; decompiled: string | null }>,
  index: MemoryIndex,
  cap = 20000,
): ScanResult {
  const refs: MemoryRef[] = []
  if (index.regions.length === 0) return { refs, truncated: false }
  for (const fn of functions) {
    const src = fn.decompiled
    if (!src) continue
    ADDRESS_TOKEN.lastIndex = 0
    let m: RegExpExecArray | null
    // Line numbers are counted incrementally, so the scan stays linear.
    let line = 1, counted = 0
    while ((m = ADDRESS_TOKEN.exec(src)) !== null) {
      const hex = m[1] ?? m[3]
      const hit = lookup(index, BigInt('0x' + hex))
      if (!hit) continue
      for (let i = counted; i < m.index; i++) if (src.charCodeAt(i) === 10) line++
      counted = m.index
      const ls = src.lastIndexOf('\n', m.index) + 1
      let le = src.indexOf('\n', m.index)
      if (le < 0) le = src.length
      refs.push({
        fn: fn.name,
        line,
        addr: fmtAddr(BigInt('0x' + hex)),
        regionName: hit.region.name,
        label: describeHit(hit),
        text: src.slice(ls, le).trim().slice(0, 160),
        constant: m[1] !== undefined,
      })
      if (refs.length >= cap) return { refs, truncated: true }
    }
  }
  return { refs, truncated: false }
}

/**
 * Replace generated global names that sit exactly on a register with
 * `REGION.REGISTER`. Only whole-register hits are renamed: an address in the
 * middle of a register, or in a region without registers (plain RAM), keeps
 * its generated name so user renames of those globals keep working. Bare
 * constants are left alone, since they may not be addresses at all.
 */
export function labelRegisters(text: string, index: MemoryIndex): string {
  if (index.regions.length === 0 || !text) return text
  return text.replace(ADDRESS_TOKEN, (whole, _constHex, _named, namedHex: string | undefined) => {
    if (namedHex === undefined) return whole
    const hit = lookup(index, BigInt('0x' + namedHex))
    if (!hit || !hit.register || hit.registerDelta !== 0) return whole
    return `${hit.region.name}.${hit.register.name}`
  })
}
