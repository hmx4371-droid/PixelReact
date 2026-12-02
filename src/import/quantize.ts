import { deltaE, labDistance, rgbToLab, type RGB } from '../core/color'

export interface QuantizeOptions {
  maxColors: number
  /** 合并阈值，ΔE76。2–3 只合并肉眼难辨的噪声 */
  threshold: number
}

export interface QuantizeResult {
  palette: RGB[]
  /** 每格对应的调色板索引 */
  index: Uint16Array
  counts: number[]
}

interface Entry {
  rgb: RGB
  lab: [number, number, number]
  n: number
}

interface Cluster {
  lab: [number, number, number]
  rgbSum: [number, number, number]
  n: number
}

function buildEntries(colors: RGB[]): Entry[] {
  const map = new Map<number, { rgb: RGB; n: number }>()
  for (const c of colors) {
    const key = (c.r << 16) | (c.g << 8) | c.b
    const found = map.get(key)
    if (found) found.n++
    else map.set(key, { rgb: { r: c.r, g: c.g, b: c.b }, n: 1 })
  }
  const entries = [...map.values()].map(({ rgb, n }) => ({ rgb, lab: rgbToLab(rgb), n }))
  entries.sort((a, b) => b.n - a.n)
  return entries
}

function nearest(clusters: Cluster[], lab: [number, number, number]): { index: number; dist: number } {
  let index = 0
  let dist = Infinity
  for (let i = 0; i < clusters.length; i++) {
    const d = labDistance(clusters[i].lab, lab)
    if (d < dist) {
      dist = d
      index = i
    }
  }
  return { index, dist }
}

function makeCluster(rgb: RGB, n: number): Cluster {
  return {
    lab: rgbToLab(rgb),
    rgbSum: [rgb.r * n, rgb.g * n, rgb.b * n],
    n,
  }
}

function clusterRgb(c: Cluster): RGB {
  if (c.n <= 0) return { r: 0, g: 0, b: 0 }
  return {
    r: Math.round(c.rgbSum[0] / c.n),
    g: Math.round(c.rgbSum[1] / c.n),
    b: Math.round(c.rgbSum[2] / c.n),
  }
}

function reduceClusters(clusters: Cluster[], maxColors: number): Cluster[] {
  if (clusters.length <= maxColors) return clusters

  const alive = clusters.map(() => true)
  const version = clusters.map(() => 0)
  let aliveCount = clusters.length

  type Pair = { d: number; i: number; j: number; vi: number; vj: number }
  const heap: Pair[] = []

  const push = (p: Pair) => {
    heap.push(p)
    let i = heap.length - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (heap[parent].d <= heap[i].d) break
      ;[heap[parent], heap[i]] = [heap[i], heap[parent]]
      i = parent
    }
  }

  const pop = (): Pair | null => {
    if (!heap.length) return null
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let smallest = i
        if (l < heap.length && heap[l].d < heap[smallest].d) smallest = l
        if (r < heap.length && heap[r].d < heap[smallest].d) smallest = r
        if (smallest === i) break
        ;[heap[i], heap[smallest]] = [heap[smallest], heap[i]]
        i = smallest
      }
    }
    return top
  }

  for (let i = 0; i < clusters.length; i++) {
    for (let j = i + 1; j < clusters.length; j++) {
      push({ d: labDistance(clusters[i].lab, clusters[j].lab), i, j, vi: 0, vj: 0 })
    }
  }

  while (aliveCount > maxColors) {
    let pair: Pair | null = null
    for (;;) {
      const candidate = pop()
      if (!candidate) break
      if (!alive[candidate.i] || !alive[candidate.j]) continue
      if (version[candidate.i] !== candidate.vi || version[candidate.j] !== candidate.vj) continue
      pair = candidate
      break
    }
    if (!pair) break

    const { i, j } = pair
    const a = clusters[i]
    const b = clusters[j]
    a.rgbSum[0] += b.rgbSum[0]
    a.rgbSum[1] += b.rgbSum[1]
    a.rgbSum[2] += b.rgbSum[2]
    a.n += b.n
    a.lab = rgbToLab(clusterRgb(a))
    alive[j] = false
    version[i]++
    version[j]++
    aliveCount--

    for (let k = 0; k < clusters.length; k++) {
      if (!alive[k] || k === i) continue
      push({ d: labDistance(a.lab, clusters[k].lab), i, j: k, vi: version[i], vj: version[k] })
    }
  }

  return clusters.filter((_, i) => alive[i])
}

export function quantizePalette(colors: RGB[], opts: QuantizeOptions): QuantizeResult {
  const maxColors = Math.max(2, Math.min(256, opts.maxColors))
  const threshold = Math.max(0.1, opts.threshold)
  const entries = buildEntries(colors)

  let clusters: Cluster[] = []
  for (const entry of entries) {
    if (!clusters.length) {
      clusters.push(makeCluster(entry.rgb, entry.n))
      continue
    }
    const { index, dist } = nearest(clusters, entry.lab)
    if (dist <= threshold) {
      const c = clusters[index]
      c.rgbSum[0] += entry.rgb.r * entry.n
      c.rgbSum[1] += entry.rgb.g * entry.n
      c.rgbSum[2] += entry.rgb.b * entry.n
      c.n += entry.n
      c.lab = rgbToLab(clusterRgb(c))
    } else {
      clusters.push(makeCluster(entry.rgb, entry.n))
    }
  }

  if (clusters.length > maxColors) clusters = reduceClusters(clusters, maxColors)

  const index = new Uint16Array(colors.length)
  const counts = new Array(clusters.length).fill(0)
  for (let i = 0; i < colors.length; i++) {
    const { index: id } = nearest(clusters, rgbToLab(colors[i]))
    index[i] = id
    counts[id]++
  }

  // 按使用量排序，让主色/背景排在前面
  const order = counts.map((_, i) => i).sort((a, b) => counts[b] - counts[a])
  const remap = new Map<number, number>()
  order.forEach((oldIndex, newIndex) => remap.set(oldIndex, newIndex))
  for (let i = 0; i < index.length; i++) index[i] = remap.get(index[i]) ?? 0

  return {
    palette: order.map((i) => clusterRgb(clusters[i])),
    index,
    counts: order.map((i) => counts[i]),
  }
}

export function maxDelta(colors: RGB[], palette: RGB[], index: Uint16Array): number {
  let max = 0
  for (let i = 0; i < colors.length; i++) {
    const d = deltaE(colors[i], palette[index[i]])
    if (d > max) max = d
  }
  return max
}
