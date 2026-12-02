export interface GridGuess {
  cols: number
  rows: number
  pitchX: number
  pitchY: number
  offsetX: number
  offsetY: number
  /** 0..1，块边界一致性。接近 1 表示格内几乎无色变 */
  confidence: number
  method: 'profile' | 'identity'
}

interface AxisGuess {
  pitch: number
  offset: number
  purity: number
  ratio: number
  score: number
}

const MAX_PITCH = 256

function gradientProfile(img: ImageData, axis: 'x' | 'y'): Float32Array {
  const { width, height, data } = img
  const length = axis === 'x' ? width : height
  const other = axis === 'x' ? height : width
  const prof = new Float32Array(length)
  // 大图抽行，成本可控且不影响周期性
  const step = Math.max(1, Math.floor(other / 768))
  for (let a = 1; a < length; a++) {
    let sum = 0
    for (let b = 0; b < other; b += step) {
      const i1 = axis === 'x' ? (b * width + a) * 4 : (a * width + b) * 4
      const i0 = axis === 'x' ? (b * width + a - 1) * 4 : ((a - 1) * width + b) * 4
      const a0 = data[i0 + 3]
      const a1 = data[i1 + 3]
      if (a0 === 0 && a1 === 0) continue
      sum +=
        Math.abs(data[i0] - data[i1]) +
        Math.abs(data[i0 + 1] - data[i1 + 1]) +
        Math.abs(data[i0 + 2] - data[i1 + 2]) +
        Math.abs(a0 - a1) * 2
    }
    prof[a] = sum / step
  }
  return prof
}

/**
 * 对给定格宽枚举相位，计算三个量：
 * - purity：边界能量占全部梯度能量的比例（真格宽接近 1，倍频格宽会漏掉内部色变）
 * - ratio：边界平均强度 / 全局平均强度（噪声图里任何 p 都接近 1，可排除细分格）
 * - score：两者相乘，兼顾“不漏”和“不细分”
 */
function scorePitch(prof: Float32Array, pitch: number, offsetHint?: number): AxisGuess {
  const n = prof.length
  let total = 0
  for (let i = 1; i < n; i++) total += prof[i]
  const globalMean = total / Math.max(1, n - 1)

  let bestOffset = 0
  let bestBoundary = -1
  let bestCount = 1

  const scan = (from: number, to: number, step: number) => {
    for (let o = from; o <= to; o += step) {
      let sum = 0
      let count = 0
      for (let x = o; x < n; x += pitch) {
        sum += prof[Math.round(x)] ?? 0
        count++
      }
      if (count > 0 && sum / count > bestBoundary) {
        bestBoundary = sum / count
        bestOffset = o
        bestCount = count
      }
    }
  }

  if (offsetHint === undefined) {
    scan(0, Math.max(0, pitch - 0.0001), 1)
  } else {
    scan(offsetHint - 2, offsetHint + 2, 0.25)
  }

  const boundarySum = bestBoundary * bestCount
  const purity = total > 0 ? Math.min(1, boundarySum / total) : 0
  const ratio = globalMean > 0 ? bestBoundary / globalMean : 0
  return { pitch, offset: bestOffset, purity, ratio, score: ratio * purity }
}

function detectAxis(prof: Float32Array): AxisGuess {
  const n = prof.length
  const maxPitch = Math.max(2, Math.min(MAX_PITCH, Math.floor(n / 4)))
  let best: AxisGuess | null = null

  for (let p = 2; p <= maxPitch; p++) {
    const s = scorePitch(prof, p)
    if (s.ratio < 1.45 || s.purity < 0.25) continue
    if (!best || s.score > best.score + 1e-6) best = s
  }
  if (!best) return { pitch: 1, offset: 0, purity: 0, ratio: 0, score: 0 }

  // 亚像素精修：处理被非整数倍缩放过的图
  if (best.purity < 0.999 || best.ratio < 40) {
    let refined = best
    for (let p = best.pitch - 0.55; p <= best.pitch + 0.55; p += 0.05) {
      if (p < 2) continue
      const s = scorePitch(prof, p, best.offset)
      if (s.score > refined.score + 0.002) refined = s
    }
    best = refined
  }
  return best
}

function confidenceOf(axis: AxisGuess): number {
  if (axis.pitch < 2) return 0
  return Math.max(0, Math.min(1, axis.score / 3))
}

export function detectGrid(img: ImageData): GridGuess {
  const gx = detectAxis(gradientProfile(img, 'x'))
  const gy = detectAxis(gradientProfile(img, 'y'))

  const usableX = gx.pitch >= 2
  const usableY = gy.pitch >= 2

  if (!usableX && !usableY) {
    return {
      cols: img.width,
      rows: img.height,
      pitchX: 1,
      pitchY: 1,
      offsetX: 0,
      offsetY: 0,
      confidence: 0,
      method: 'identity',
    }
  }

  const pitchX = usableX ? gx.pitch : 1
  const pitchY = usableY ? gy.pitch : 1
  const offsetX = usableX ? gx.offset : 0
  const offsetY = usableY ? gy.offset : 0
  const cols = Math.max(1, Math.floor((img.width - offsetX) / pitchX))
  const rows = Math.max(1, Math.floor((img.height - offsetY) / pitchY))

  return {
    cols,
    rows,
    pitchX,
    pitchY,
    offsetX,
    offsetY,
    confidence: Math.min(confidenceOf(gx), confidenceOf(gy)),
    method: 'profile',
  }
}

/** 在已知格宽时，重新按指定格数解出 pitch（用于手动输入列/行） */
export function gridFromCount(
  img: ImageData,
  cols: number,
  rows: number,
  offsetX = 0,
  offsetY = 0,
): GridGuess {
  return {
    cols,
    rows,
    pitchX: (img.width - offsetX) / cols,
    pitchY: (img.height - offsetY) / rows,
    offsetX,
    offsetY,
    confidence: 1,
    method: 'profile',
  }
}
