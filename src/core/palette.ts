import { parseHex, rgbToOklab, toHex, type RGB } from './color'

export function normalizePalette(colors: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of colors) {
    const rgb = parseHex(raw)
    if (!rgb) continue
    const hex = toHex(rgb)
    if (seen.has(hex)) continue
    seen.add(hex)
    out.push(hex)
  }
  return out
}

export function addToPalette(palette: string[], hex: string): string[] {
  const rgb = parseHex(hex)
  if (!rgb) return palette
  const normalized = toHex(rgb)
  if (palette.includes(normalized)) return palette
  return [...palette, normalized]
}

export function sortByLuma(colors: string[]): string[] {
  return [...colors].sort((a, b) => {
    const ca = parseHex(a)
    const cb = parseHex(b)
    if (!ca || !cb) return 0
    const la = rgbToOklab(ca)[0]
    const lb = rgbToOklab(cb)[0]
    return lb - la
  })
}

export function sortByHue(colors: string[]): string[] {
  return [...colors].sort((a, b) => {
    const ca = parseHex(a)
    const cb = parseHex(b)
    if (!ca || !cb) return 0
    const [la, aa, ba] = rgbToOklab(ca)
    const [lb, ab, bb] = rgbToOklab(cb)
    const ha = Math.atan2(ba, aa)
    const hb = Math.atan2(bb, ab)
    if (Math.abs(la - lb) > 0.25) return lb - la
    return ha - hb
  })
}

export function nearestPaletteIndex(palette: RGB[], c: RGB): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i]
    const dr = p.r - c.r
    const dg = p.g - c.g
    const db = p.b - c.b
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/** 解析 Lospec .hex 或任意一行一个 hex 的文本 */
export function parseHexList(text: string): string[] {
  const colors: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(/^#?([0-9a-f]{6})$/i)
    if (m) colors.push(`#${m[1].toLowerCase()}`)
  }
  return normalizePalette(colors)
}

export function toHexList(colors: string[]): string {
  return colors.map((c) => c.replace('#', '').toLowerCase()).join('\n') + '\n'
}

/** 解析 GIMP / Aseprite .gpl */
export function parseGpl(text: string): string[] {
  const colors: string[] = []
  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || /^GIMP Palette/i.test(trimmed)) continue
    if (/^(Name|Columns):/i.test(trimmed)) continue
    const m = trimmed.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})/)
    if (!m) continue
    const r = Math.min(255, Number(m[1]))
    const g = Math.min(255, Number(m[2]))
    const b = Math.min(255, Number(m[3]))
    colors.push(toHex({ r, g, b }))
  }
  return normalizePalette(colors)
}

export function toGpl(colors: string[], name = 'PixelMend'): string {
  const rows = colors.map((hex) => {
    const c = parseHex(hex) ?? { r: 0, g: 0, b: 0 }
    const pad = (n: number) => String(n).padStart(3, ' ')
    return `${pad(c.r)} ${pad(c.g)} ${pad(c.b)}\t${hex.toUpperCase()}`
  })
  return ['GIMP Palette', `Name: ${name}`, `Columns: ${Math.min(8, colors.length || 8)}`, '#', ...rows].join('\n') + '\n'
}

export function isHexColor(value: string): boolean {
  return parseHex(value) !== null
}
