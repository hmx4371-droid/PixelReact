import { pack, parseHex, unpack, type RGB } from './color'

export interface GridInfo {
  cols: number
  rows: number
  pitchX: number
  pitchY: number
  offsetX: number
  offsetY: number
  scale: number
}

export interface SourceMeta {
  fileName: string
  width: number
  height: number
  background: string
  grid: GridInfo
}

export interface DocMeta {
  name: string
  source?: SourceMeta
}

export interface PixelDoc {
  width: number
  height: number
  /** 0xAABBGGRR */
  data: Uint32Array
  palette: string[]
  meta: DocMeta
}

export const TRANSPARENT = 0

export function createDoc(
  width: number,
  height: number,
  opts: { fill?: RGB | null; palette?: string[]; name?: string } = {},
): PixelDoc {
  const data = new Uint32Array(width * height)
  if (opts.fill) data.fill(pack(opts.fill, 255))
  const palette = opts.palette ? [...opts.palette] : ['#1b1b19', '#ffffff']
  return {
    width,
    height,
    data,
    palette,
    meta: { name: opts.name ?? '未命名' },
  }
}

export function cloneDoc(doc: PixelDoc): PixelDoc {
  return {
    width: doc.width,
    height: doc.height,
    data: doc.data.slice(),
    palette: [...doc.palette],
    meta: { ...doc.meta, source: doc.meta.source ? { ...doc.meta.source } : undefined },
  }
}

export function inBounds(doc: PixelDoc, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < doc.width && y < doc.height
}

export function getPixel(doc: PixelDoc, x: number, y: number): number {
  if (!inBounds(doc, x, y)) return 0
  return doc.data[y * doc.width + x]
}

export function setPixel(doc: PixelDoc, x: number, y: number, value: number): boolean {
  if (!inBounds(doc, x, y)) return false
  const i = y * doc.width + x
  if (doc.data[i] === value) return false
  doc.data[i] = value
  return true
}

export function fillDoc(doc: PixelDoc, value: number) {
  doc.data.fill(value)
}

export function replaceColor(doc: PixelDoc, from: number, to: number) {
  for (let i = 0; i < doc.data.length; i++) {
    if (doc.data[i] === from) doc.data[i] = to
  }
}

export function clearDoc(doc: PixelDoc) {
  doc.data.fill(TRANSPARENT)
}

/** 只保留画布内非透明像素的包围盒；全透明返回 null */
export function contentBounds(doc: PixelDoc) {
  let minX = doc.width
  let minY = doc.height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < doc.height; y++) {
    for (let x = 0; x < doc.width; x++) {
      const v = doc.data[y * doc.width + x]
      if ((v >>> 24) === 0) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

export type Anchor = 'top-left' | 'center'

export function resizeDoc(doc: PixelDoc, width: number, height: number, anchor: Anchor = 'top-left'): PixelDoc {
  const next = createDoc(width, height, { palette: doc.palette, name: doc.meta.name })
  next.meta = { ...doc.meta }
  const dx = anchor === 'center' ? Math.floor((width - doc.width) / 2) : 0
  const dy = anchor === 'center' ? Math.floor((height - doc.height) / 2) : 0
  for (let y = 0; y < doc.height; y++) {
    const ty = y + dy
    if (ty < 0 || ty >= height) continue
    for (let x = 0; x < doc.width; x++) {
      const tx = x + dx
      if (tx < 0 || tx >= width) continue
      next.data[ty * width + tx] = doc.data[y * doc.width + x]
    }
  }
  return next
}

export function cropDoc(doc: PixelDoc, x0: number, y0: number, width: number, height: number): PixelDoc {
  const next = createDoc(width, height, { palette: doc.palette, name: doc.meta.name })
  next.meta = { ...doc.meta }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = x0 + x
      const sy = y0 + y
      if (sx < 0 || sy < 0 || sx >= doc.width || sy >= doc.height) continue
      next.data[y * width + x] = doc.data[sy * doc.width + sx]
    }
  }
  return next
}

export function flipDoc(doc: PixelDoc, axis: 'x' | 'y') {
  const { width, height, data } = doc
  if (axis === 'x') {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < Math.floor(width / 2); x++) {
        const a = y * width + x
        const b = y * width + (width - 1 - x)
        const t = data[a]
        data[a] = data[b]
        data[b] = t
      }
    }
  } else {
    for (let y = 0; y < Math.floor(height / 2); y++) {
      for (let x = 0; x < width; x++) {
        const a = y * width + x
        const b = (height - 1 - y) * width + x
        const t = data[a]
        data[a] = data[b]
        data[b] = t
      }
    }
  }
}

export function rotateDoc(doc: PixelDoc, dir: 1 | -1 = 1): PixelDoc {
  const next = createDoc(doc.height, doc.width, { palette: doc.palette, name: doc.meta.name })
  next.meta = { ...doc.meta }
  for (let y = 0; y < doc.height; y++) {
    for (let x = 0; x < doc.width; x++) {
      const v = doc.data[y * doc.width + x]
      const nx = dir === 1 ? doc.height - 1 - y : y
      const ny = dir === 1 ? x : doc.width - 1 - x
      next.data[ny * next.width + nx] = v
    }
  }
  return next
}

/** 统计实际使用的颜色（含透明），用于“从画布提取调色板” */
export function usedColors(doc: PixelDoc, max = 256): string[] {
  const seen = new Map<number, number>()
  for (let i = 0; i < doc.data.length; i++) {
    const v = doc.data[i]
    if ((v >>> 24) === 0) continue
    seen.set(v, (seen.get(v) ?? 0) + 1)
  }
  return [...seen.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([v]) => {
      const c = unpack(v)
      return `#${c.r.toString(16).padStart(2, '0')}${c.g.toString(16).padStart(2, '0')}${c.b
        .toString(16)
        .padStart(2, '0')}`
    })
}

export function paletteRgb(doc: PixelDoc): RGB[] {
  return doc.palette.map((hex) => parseHex(hex) ?? { r: 0, g: 0, b: 0 })
}

export function docToImageData(doc: PixelDoc): ImageData {
  const bytes = new Uint8ClampedArray(doc.data.buffer, doc.data.byteOffset, doc.width * doc.height * 4)
  return new ImageData(bytes, doc.width, doc.height, { colorSpace: 'srgb' })
}
