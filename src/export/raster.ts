import { parseHex } from '../core/color'
import { docToImageData, type PixelDoc } from '../core/doc'

export type RasterFormat = 'png' | 'webp' | 'jpeg'

export interface RasterOptions {
  scale: number
  background: 'transparent' | 'color'
  color: string
  grid: boolean
}

export function renderToCanvas(doc: PixelDoc, opts: RasterOptions): HTMLCanvasElement {
  const scale = Math.max(0.1, opts.scale)
  const w = Math.max(1, Math.round(doc.width * scale))
  const h = Math.max(1, Math.round(doc.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  if (opts.background === 'color') {
    const c = parseHex(opts.color) ?? { r: 255, g: 255, b: 255 }
    ctx.fillStyle = `rgb(${c.r} ${c.g} ${c.b})`
    ctx.fillRect(0, 0, w, h)
  }

  const src = document.createElement('canvas')
  src.width = doc.width
  src.height = doc.height
  const sctx = src.getContext('2d')!
  sctx.putImageData(docToImageData(doc), 0, 0)

  ctx.imageSmoothingEnabled = false
  ctx.drawImage(src, 0, 0, doc.width, doc.height, 0, 0, w, h)

  if (opts.grid && scale >= 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)'
    for (let x = 1; x < doc.width; x++) {
      ctx.fillRect(Math.round(x * scale), 0, 1, h)
    }
    for (let y = 1; y < doc.height; y++) {
      ctx.fillRect(0, Math.round(y * scale), w, 1)
    }
  }

  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: RasterFormat, quality = 0.92): Promise<Blob> {
  const type = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg'
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('导出失败'))
      },
      type,
      format === 'png' ? undefined : quality,
    )
  })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function sanitizeName(name: string): string {
  const trimmed = name.trim().replace(/[\\/:*?"<>|]+/g, '-')
  return trimmed || 'pixel'
}

export async function copyPngToClipboard(doc: PixelDoc, opts: RasterOptions): Promise<boolean> {
  try {
    const canvas = renderToCanvas(doc, opts)
    const blob = await canvasToBlob(canvas, 'png')
    const item = new ClipboardItem({ 'image/png': blob })
    await navigator.clipboard.write([item])
    return true
  } catch {
    return false
  }
}
