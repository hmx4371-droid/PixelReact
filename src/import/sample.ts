import type { RGBA } from '../core/color'
import type { GridGuess } from './detectGrid'

export type SampleMode = 'center' | 'median' | 'mode' | 'average'

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v
}

/**
 * 逐格采样。radius 表示取单元格中心多大比例的区域（0.2–1）。
 * 对整数倍放大的干净图，四种模式结果完全一致；带噪图推荐 median / average。
 */
export function sampleCells(
  img: ImageData,
  grid: GridGuess,
  mode: SampleMode = 'center',
  radius = 0.6,
): RGBA[] {
  const { data, width } = img
  const ratio = clamp(radius, 0.05, 1)
  const out: RGBA[] = []

  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const x0f = grid.offsetX + col * grid.pitchX
      const y0f = grid.offsetY + row * grid.pitchY
      const insetX = (grid.pitchX * (1 - ratio)) / 2
      const insetY = (grid.pitchY * (1 - ratio)) / 2
      let x0 = Math.round(x0f + insetX)
      let x1 = Math.round(x0f + grid.pitchX - insetX)
      let y0 = Math.round(y0f + insetY)
      let y1 = Math.round(y0f + grid.pitchY - insetY)
      if (x1 <= x0) x1 = x0 + 1
      if (y1 <= y0) y1 = y0 + 1
      x0 = clamp(x0, 0, width - 1)
      x1 = clamp(x1, x0 + 1, width)
      y0 = clamp(y0, 0, img.height - 1)
      y1 = clamp(y1, y0 + 1, img.height)

      if (mode === 'mode') {
        out.push(sampleMode(data, width, x0, x1, y0, y1))
      } else if (mode === 'median') {
        out.push(sampleMedian(data, width, x0, x1, y0, y1))
      } else if (mode === 'average') {
        out.push(sampleAverage(data, width, x0, x1, y0, y1))
      } else {
        const cx = clamp(Math.floor((x0 + x1) / 2), 0, width - 1)
        const cy = clamp(Math.floor((y0 + y1) / 2), 0, img.height - 1)
        const i = (cy * width + cx) * 4
        out.push({ r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] })
      }
    }
  }

  return out
}

function sampleAverage(data: Uint8ClampedArray, width: number, x0: number, x1: number, y0: number, y1: number): RGBA {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  let n = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4
      const alpha = data[i + 3]
      r += data[i] * alpha
      g += data[i + 1] * alpha
      b += data[i + 2] * alpha
      a += alpha
      n++
    }
  }
  if (n === 0) return { r: 0, g: 0, b: 0, a: 0 }
  const aw = a / 255 || 1
  return {
    r: Math.round(r / aw),
    g: Math.round(g / aw),
    b: Math.round(b / aw),
    a: Math.round(a / n),
  }
}

function sampleMedian(data: Uint8ClampedArray, width: number, x0: number, x1: number, y0: number, y1: number): RGBA {
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  const as: number[] = []
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] === 0) continue
      rs.push(data[i])
      gs.push(data[i + 1])
      bs.push(data[i + 2])
      as.push(data[i + 3])
    }
  }
  if (!rs.length) return { r: 0, g: 0, b: 0, a: 0 }
  const mid = (arr: number[]) => {
    arr.sort((p, q) => p - q)
    return arr[Math.floor(arr.length / 2)]
  }
  return { r: mid(rs), g: mid(gs), b: mid(bs), a: mid(as) }
}

function sampleMode(data: Uint8ClampedArray, width: number, x0: number, x1: number, y0: number, y1: number): RGBA {
  const counts = new Map<number, number>()
  let bestKey = 0
  let bestCount = -1
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] === 0) continue
      const key = (data[i + 3] << 24) | (data[i + 2] << 16) | (data[i + 1] << 8) | data[i]
      const next = (counts.get(key) ?? 0) + 1
      counts.set(key, next)
      if (next > bestCount) {
        bestCount = next
        bestKey = key
      }
    }
  }
  if (bestCount < 0) return { r: 0, g: 0, b: 0, a: 0 }
  return { r: bestKey & 255, g: (bestKey >>> 8) & 255, b: (bestKey >>> 16) & 255, a: (bestKey >>> 24) & 255 }
}
