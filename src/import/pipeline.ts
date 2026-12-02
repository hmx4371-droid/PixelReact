import { deltaE, pack, toHex, type RGB } from '../core/color'
import { createDoc, type PixelDoc } from '../core/doc'
import { detectGrid, type GridGuess } from './detectGrid'
import { maxDelta, quantizePalette } from './quantize'
import { sampleCells, type SampleMode } from './sample'

export interface ImportSettings {
  cols: number
  rows: number
  pitchX: number
  pitchY: number
  offsetX: number
  offsetY: number
  sample: SampleMode
  radius: number
  maxColors: number
  threshold: number
  background: 'keep' | 'transparent'
  crop: boolean
}

export interface ImportResult {
  doc: PixelDoc
  grid: GridGuess
  palette: RGB[]
  background: RGB | null
  stats: {
    colors: number
    maxDelta: number
    backgroundCoverage: number
    cropped: { x: number; y: number; w: number; h: number } | null
    sourceScale: number
  }
  reference: HTMLCanvasElement
}

export function settingsFromGrid(grid: GridGuess): ImportSettings {
  return {
    cols: grid.cols,
    rows: grid.rows,
    pitchX: grid.pitchX,
    pitchY: grid.pitchY,
    offsetX: grid.offsetX,
    offsetY: grid.offsetY,
    sample: 'center',
    radius: 0.6,
    maxColors: 24,
    threshold: 2.3,
    background: 'transparent',
    crop: false,
  }
}

export function autoDetect(img: ImageData): { grid: GridGuess; settings: ImportSettings } {
  const grid = detectGrid(img)
  return { grid, settings: settingsFromGrid(grid) }
}

/**
 * 估算合适的颜色上限：从少到多试，取第一个平均色差可接受的档位。
 * AI 出图常把同一块色打散成几十个近似色，给太少会把阴影压平，给太多又会留下噪点。
 */
export function suggestMaxColors(img: ImageData, grid: GridGuess, sample: SampleMode, radius: number): number {
  const cells = sampleCells(img, grid, sample, radius)
  const colors: RGB[] = cells.map((c) => ({ r: c.r, g: c.g, b: c.b }))
  for (const limit of [8, 12, 16, 24, 32, 48]) {
    const { palette, index } = quantizePalette(colors, { maxColors: limit, threshold: 2.3 })
    // 背景通常占一大片且几乎无色差，算平均时排除，否则永远显得「够用」
    const { mask } = backgroundMask(index, grid.cols, grid.rows)
    let sum = 0
    let n = 0
    for (let i = 0; i < colors.length; i++) {
      if (mask[i]) continue
      sum += deltaE(colors[i], palette[index[i]])
      n++
    }
    if (n > 0 && sum / n <= 3.1) return limit
  }
  return 64
}

/** 边界颜色投票 + 与边界连通的区域才透明，避免误删角色内部的白色 */
function backgroundMask(index: Uint16Array, cols: number, rows: number): { bgIndex: number | null; mask: Uint8Array } {
  const mask = new Uint8Array(cols * rows)
  const votes = new Map<number, number>()
  let voteCount = 0
  const add = (i: number) => {
    votes.set(index[i], (votes.get(index[i]) ?? 0) + 1)
    voteCount++
  }
  for (let x = 0; x < cols; x++) {
    add(x)
    add((rows - 1) * cols + x)
  }
  for (let y = 0; y < rows; y++) {
    add(y * cols)
    add(y * cols + cols - 1)
  }
  let bgIndex: number | null = null
  let best = 0
  for (const [k, v] of votes) {
    if (v > best) {
      best = v
      bgIndex = k
    }
  }
  if (bgIndex === null || best / Math.max(1, voteCount) < 0.6) return { bgIndex: null, mask }

  const stack: number[] = []
  for (let x = 0; x < cols; x++) {
    if (index[x] === bgIndex) stack.push(x)
    const bottom = (rows - 1) * cols + x
    if (index[bottom] === bgIndex) stack.push(bottom)
  }
  for (let y = 0; y < rows; y++) {
    const l = y * cols
    const r = y * cols + cols - 1
    if (index[l] === bgIndex) stack.push(l)
    if (index[r] === bgIndex) stack.push(r)
  }
  while (stack.length) {
    const i = stack.pop()!
    if (mask[i]) continue
    if (index[i] !== bgIndex) continue
    mask[i] = 1
    const x = i % cols
    const y = (i / cols) | 0
    if (x > 0) stack.push(i - 1)
    if (x < cols - 1) stack.push(i + 1)
    if (y > 0) stack.push(i - cols)
    if (y < rows - 1) stack.push(i + cols)
  }
  return { bgIndex, mask }
}

export function buildImport(
  img: ImageData,
  bitmap: ImageBitmap,
  settings: ImportSettings,
  fileName: string,
): ImportResult {
  const grid: GridGuess = {
    cols: Math.max(1, Math.round(settings.cols)),
    rows: Math.max(1, Math.round(settings.rows)),
    pitchX: settings.pitchX,
    pitchY: settings.pitchY,
    offsetX: settings.offsetX,
    offsetY: settings.offsetY,
    confidence: 1,
    method: 'profile',
  }

  const cells = sampleCells(img, grid, settings.sample, settings.radius)
  const colors: RGB[] = cells.map((c) => ({ r: c.r, g: c.g, b: c.b }))
  const { palette, index, counts } = quantizePalette(colors, {
    maxColors: settings.maxColors,
    threshold: settings.threshold,
  })

  const bg = backgroundMask(index, grid.cols, grid.rows)
  const bgCoverage = bg.bgIndex === null ? 0 : counts[bg.bgIndex] / (grid.cols * grid.rows)

  const total = grid.cols * grid.rows
  const data = new Uint32Array(total)
  for (let i = 0; i < total; i++) {
    const cell = cells[i]
    const transparent = cell.a < 128 || (settings.background === 'transparent' && bg.mask[i] === 1)
    if (transparent) {
      data[i] = 0
    } else {
      data[i] = pack(palette[index[i]], 255)
    }
  }

  let crop: { x: number; y: number; w: number; h: number } | null = null
  if (settings.crop) {
    let minX = grid.cols
    let minY = grid.rows
    let maxX = -1
    let maxY = -1
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        if ((data[y * grid.cols + x] >>> 24) === 0) continue
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
    if (maxX >= 0) crop = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
  }

  const outW = crop ? crop.w : grid.cols
  const outH = crop ? crop.h : grid.rows
  const doc = createDoc(outW, outH, { palette: palette.map(toHex), name: fileName.replace(/\.[^.]+$/, '') })
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const sx = x + (crop?.x ?? 0)
      const sy = y + (crop?.y ?? 0)
      doc.data[y * outW + x] = data[sy * grid.cols + sx]
    }
  }

  const backgroundRgb = bg.bgIndex !== null ? palette[bg.bgIndex] : null
  doc.meta.source = {
    fileName,
    width: img.width,
    height: img.height,
    background: backgroundRgb ? toHex(backgroundRgb) : '',
    grid: {
      cols: grid.cols,
      rows: grid.rows,
      pitchX: grid.pitchX,
      pitchY: grid.pitchY,
      offsetX: grid.offsetX,
      offsetY: grid.offsetY,
      scale: grid.pitchX,
    },
  }

  const reference = makeReference(bitmap, grid, crop)

  return {
    doc,
    grid,
    palette,
    background: backgroundRgb,
    stats: {
      colors: palette.length,
      maxDelta: maxDelta(colors, palette, index),
      backgroundCoverage: bgCoverage,
      cropped: crop,
      sourceScale: grid.pitchX,
    },
    reference,
  }
}

/** 把原图按网格映射成与文档同尺寸的参考图 */
export function makeReference(
  bitmap: ImageBitmap,
  grid: GridGuess,
  crop: { x: number; y: number; w: number; h: number } | null,
): HTMLCanvasElement {
  const w = crop ? crop.w : grid.cols
  const h = crop ? crop.h : grid.rows
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const sx = grid.offsetX + (crop?.x ?? 0) * grid.pitchX
  const sy = grid.offsetY + (crop?.y ?? 0) * grid.pitchY
  const sw = w * grid.pitchX
  const sh = h * grid.pitchY
  if (sw > 0 && sh > 0) {
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h)
  }
  return canvas
}

/** 生成导入面板里用于对比的预览画布（文档像素 1:1） */
export function docToCanvas(doc: PixelDoc): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = doc.width
  canvas.height = doc.height
  const ctx = canvas.getContext('2d')!
  const bytes = new Uint8ClampedArray(doc.data.buffer, doc.data.byteOffset, doc.width * doc.height * 4)
  ctx.putImageData(new ImageData(bytes, doc.width, doc.height, { colorSpace: 'srgb' }), 0, 0)
  return canvas
}
