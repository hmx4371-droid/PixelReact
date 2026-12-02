import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { PNG } from 'pngjs'
import { detectGrid } from '../src/import/detectGrid'
import { sampleCells } from '../src/import/sample'
import { quantizePalette } from '../src/import/quantize'

function makeImage(width: number, height: number, paint: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y)
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  }
  return { width, height, data } as unknown as ImageData
}

const BASE: [number, number, number][] = [
  [20, 18, 16],
  [226, 220, 190],
  [120, 90, 60],
  [230, 120, 40],
  [250, 250, 250],
  [80, 110, 150],
]

function spriteCell(x: number, y: number) {
  const v = (x * 7 + y * 13 + ((x * y) % 5)) % BASE.length
  return BASE[v]
}

function upscale(cols: number, rows: number, pitch: number, offset: number, noise = 0) {
  return makeImage(cols * pitch + offset * 2, rows * pitch + offset * 2, (px, py) => {
    const cx = Math.floor((px - offset) / pitch)
    const cy = Math.floor((py - offset) / pitch)
    const inside = px >= offset && py >= offset && cx >= 0 && cy >= 0 && cx < cols && cy < rows
    const rgb = inside ? spriteCell(cx, cy) : BASE[1]
    const n = noise ? Math.round((Math.random() * 2 - 1) * noise) : 0
    return [rgb[0] + n, rgb[1] + n, rgb[2] + n]
  })
}

describe('detectGrid', () => {
  it('finds exact integer upscale with offset', () => {
    const img = upscale(24, 18, 7, 3)
    const g = detectGrid(img)
    expect(g.cols).toBe(24)
    expect(g.rows).toBe(18)
    expect(g.pitchX).toBe(7)
    expect(g.offsetX).toBe(3)
    expect(g.confidence).toBeGreaterThan(0.98)
  })

  it('survives small color noise', () => {
    const img = upscale(20, 20, 9, 2, 3)
    const g = detectGrid(img)
    expect(g.cols).toBe(20)
    expect(g.pitchX).toBe(9)
  })

  it('does not invent a grid for 1:1 art', () => {
    const img = upscale(40, 40, 1, 0)
    const g = detectGrid(img)
    expect(g.method).toBe('identity')
    expect(g.pitchX).toBe(1)
  })
})

describe('quantize', () => {
  it('collapses near-duplicate colors', () => {
    const colors = []
    for (let i = 0; i < 600; i++) {
      const base = BASE[i % BASE.length]
      colors.push({ r: base[0] + (i % 3) - 1, g: base[1] + (i % 2), b: base[2] })
    }
    const res = quantizePalette(colors, { maxColors: 32, threshold: 2.3 })
    expect(res.palette.length).toBeLessThanOrEqual(8)
  })
})

// 真实 AI 像素图：默认不跑，设置 PIXEL_TEST_IMAGES="a.png;b.png" 后才会断言
const REAL_FILES = (process.env.PIXEL_TEST_IMAGES ?? '')
  .split(/[;,]/)
  .map((s) => s.trim())
  .filter(Boolean)

describe('real ai pixel art', () => {
  it('detects the known 48x48 / 16px grid and a small palette', () => {
    for (const file of REAL_FILES) {
      if (!existsSync(file)) continue
      const png = PNG.sync.read(readFileSync(file))
      const img = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) } as unknown as ImageData
      const g = detectGrid(img)
      const cells = sampleCells(img, g)
      const q = quantizePalette(cells, { maxColors: 16, threshold: 2.3 })
      console.log(file.split('/').pop(), {
        cols: g.cols,
        rows: g.rows,
        pitch: g.pitchX,
        offset: g.offsetX,
        confidence: Number(g.confidence.toFixed(4)),
        colors: q.palette.length,
        counts: q.counts.slice(0, 8),
      })
      expect(g.cols).toBe(48)
      expect(g.rows).toBe(48)
      expect(g.pitchX).toBe(16)
      expect(q.palette.length).toBeLessThanOrEqual(16)
      expect(q.palette.length).toBeGreaterThanOrEqual(4)
    }
  })
})
