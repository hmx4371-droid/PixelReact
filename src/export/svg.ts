import { unpack } from '../core/color'
import type { PixelDoc } from '../core/doc'

export interface SvgOptions {
  scale: number
  background: 'transparent' | 'color'
  color: string
}

/** 每行按颜色合并连续像素为一个 rect，48×48 通常输出 10KB 以内 */
export function docToSvg(doc: PixelDoc, opts: SvgOptions): string {
  const groups = new Map<string, string[]>()
  const { width, height, data } = doc

  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      const v = data[y * width + x]
      const a = v >>> 24
      if (a < 8) {
        x++
        continue
      }
      let end = x + 1
      while (end < width && data[y * width + end] === v) end++
      const c = unpack(v)
      const hex = `#${c.r.toString(16).padStart(2, '0')}${c.g.toString(16).padStart(2, '0')}${c.b
        .toString(16)
        .padStart(2, '0')}`
      const key = a >= 250 ? hex : `${hex}@${a}`
      const list = groups.get(key) ?? []
      list.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1"/>`)
      groups.set(key, list)
      x = end
    }
  }

  const scale = Math.max(1, opts.scale)
  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`,
  )
  parts.push(`<title>${escapeXml(doc.meta.name || 'pixel art')}</title>`)
  if (opts.background === 'color') {
    parts.push(`<rect width="${width}" height="${height}" fill="${opts.color}"/>`)
  }
  for (const [key, rects] of groups) {
    const [hex, alpha] = key.split('@')
    const opacity = alpha ? ` fill-opacity="${(Number(alpha) / 255).toFixed(3)}"` : ''
    parts.push(`<g fill="${hex}"${opacity}>${rects.join('')}</g>`)
  }
  parts.push('</svg>')
  return parts.join('\n')
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (ch) => {
    switch (ch) {
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '&':
        return '&amp;'
      case '"':
        return '&quot;'
      default:
        return '&apos;'
    }
  })
}
