export interface RGB {
  r: number
  g: number
  b: number
}

export interface RGBA extends RGB {
  a: number
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

export function parseHex(input: string): RGB | null {
  const m = HEX_RE.exec(input.trim())
  if (!m) return null
  let hex = m[1]
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2]
  const n = parseInt(hex, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function toHex(c: RGB): string {
  const r = clamp255(c.r).toString(16).padStart(2, '0')
  const g = clamp255(c.g).toString(16).padStart(2, '0')
  const b = clamp255(c.b).toString(16).padStart(2, '0')
  return `#${r}${g}${b}`
}

function clamp255(v: number) {
  return Math.max(0, Math.min(255, Math.round(v)))
}

/** 0xAABBGGRR —— 直接对应 ImageData 在小端机器上的内存布局 */
export function pack(c: RGB, a = 255): number {
  return (((a & 255) << 24) | ((c.b & 255) << 16) | ((c.g & 255) << 8) | (c.r & 255)) >>> 0
}

export function unpack(v: number): RGBA {
  return {
    r: v & 255,
    g: (v >>> 8) & 255,
    b: (v >>> 16) & 255,
    a: (v >>> 24) & 255,
  }
}

export function srgbToLinear(v: number): number {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/** OKLab，L 0..1，a/b 约 -0.4..0.4 */
export function rgbToOklab(c: RGB): [number, number, number] {
  const r = srgbToLinear(c.r)
  const g = srgbToLinear(c.g)
  const b = srgbToLinear(c.b)

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b

  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ]
}

/** CIELAB (D65)。暗部有线性过渡段，比 OKLab 的立方根更适合做“噪声合并” */
export function rgbToLab(c: RGB): [number, number, number] {
  const r = srgbToLinear(c.r)
  const g = srgbToLinear(c.g)
  const b = srgbToLinear(c.b)

  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883

  const f = (t: number) => (t > 0.008856451679 ? Math.cbrt(t) : 7.787037 * t + 16 / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** ΔE76，0–100 标度。2.3 左右是“刚能察觉”的经典阈值 */
export function deltaE(a: RGB, b: RGB): number {
  const la = rgbToLab(a)
  const lb = rgbToLab(b)
  const dl = la[0] - lb[0]
  const da = la[1] - lb[1]
  const db = la[2] - lb[2]
  return Math.sqrt(dl * dl + da * da + db * db)
}

export function labDistance(a: [number, number, number], b: [number, number, number]): number {
  const dl = a[0] - b[0]
  const da = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dl * dl + da * da + db * db)
}

export function rgbToHsv(c: RGB): { h: number; s: number; v: number } {
  const r = c.r / 255
  const g = c.g / 255
  const b = c.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  }
}

export function luminance(c: RGB): number {
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b)
}

export function isLight(c: RGB): boolean {
  return luminance(c) > 0.42
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  }
}

export function rgbToCss(c: RGB, alpha = 1): string {
  return alpha >= 1 ? `rgb(${c.r} ${c.g} ${c.b})` : `rgb(${c.r} ${c.g} ${c.b} / ${alpha})`
}
