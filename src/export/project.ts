import { createDoc, type DocMeta, type PixelDoc } from '../core/doc'

export interface ProjectFile {
  version: 1
  app: 'pixelmend'
  width: number
  height: number
  palette: string[]
  /** [颜色值, 连续格数] */
  runs: [number, number][]
  meta: DocMeta
  reference?: string
}

export function serializeProject(doc: PixelDoc, reference?: HTMLCanvasElement | null): string {
  const runs: [number, number][] = []
  let prev = doc.data[0] ?? 0
  let count = 0
  for (let i = 0; i < doc.data.length; i++) {
    const v = doc.data[i]
    if (v === prev && count > 0) count++
    else {
      if (count > 0) runs.push([prev, count])
      prev = v
      count = 1
    }
  }
  if (count > 0) runs.push([prev, count])

  const file: ProjectFile = {
    version: 1,
    app: 'pixelmend',
    width: doc.width,
    height: doc.height,
    palette: doc.palette,
    runs,
    meta: doc.meta,
  }
  if (reference && reference.width * reference.height <= 512 * 512) {
    try {
      file.reference = reference.toDataURL('image/png')
    } catch {
      /* 忽略跨域画布 */
    }
  }
  return JSON.stringify(file)
}

export function parseProject(text: string): { doc: PixelDoc; reference: HTMLCanvasElement | null } {
  const raw = JSON.parse(text) as Partial<ProjectFile>
  if (!raw || raw.app !== 'pixelmend' || raw.version !== 1) throw new Error('不是有效的工程文件')
  const width = Number(raw.width)
  const height = Number(raw.height)
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('工程尺寸无效')
  }
  const doc = createDoc(width, height, { palette: raw.palette ?? ['#000000', '#ffffff'], name: raw.meta?.name ?? '未命名' })
  if (raw.meta) doc.meta = raw.meta

  let i = 0
  for (const [value, count] of raw.runs ?? []) {
    for (let k = 0; k < count && i < doc.data.length; k++) doc.data[i++] = value
  }

  let reference: HTMLCanvasElement | null = null
  if (raw.reference) {
    const img = new Image()
    img.src = raw.reference
    const canvas = document.createElement('canvas')
    canvas.width = doc.width
    canvas.height = doc.height
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    reference = canvas
    img.onload = () => ctx.drawImage(img, 0, 0, doc.width, doc.height)
  }

  return { doc, reference }
}
