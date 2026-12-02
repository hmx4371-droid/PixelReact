import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { parseHex, pack, type RGB } from '../core/color'
import { docToImageData, getPixel, type PixelDoc } from '../core/doc'
import { history, useEditor, type Rect } from '../state/editorStore'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 64

function stamp(doc: PixelDoc, cx: number, cy: number, size: number, value: number, symX: boolean, symY: boolean) {
  const n = Math.max(1, size)
  const off = Math.floor((n - 1) / 2)
  for (let dy = 0; dy < n; dy++) {
    for (let dx = 0; dx < n; dx++) {
      put(doc, cx - off + dx, cy - off + dy, value)
      if (symX) put(doc, doc.width - 1 - (cx - off + dx), cy - off + dy, value)
      if (symY) put(doc, cx - off + dx, doc.height - 1 - (cy - off + dy), value)
      if (symX && symY) put(doc, doc.width - 1 - (cx - off + dx), doc.height - 1 - (cy - off + dy), value)
    }
  }
}

function put(doc: PixelDoc, x: number, y: number, value: number) {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return
  doc.data[y * doc.width + x] = value
}

function lineTo(x0: number, y0: number, x1: number, y1: number, cb: (x: number, y: number) => void) {
  let dx = Math.abs(x1 - x0)
  let dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  let x = x0
  let y = y0
  for (;;) {
    cb(x, y)
    if (x === x1 && y === y1) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
}

/**
 * 圆形/椭圆：以包围盒的内切椭圆为界，取「内部且四邻有外部」的格子作为 1px 轮廓。
 * 用像素中心判定，偶数宽高时上下左右仍严格对称；比中点算法少一半特殊分支。
 */
function ellipseOutline(
  doc: PixelDoc,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  value: number,
  symX: boolean,
  symY: boolean,
) {
  const minX = Math.min(x0, x1)
  const maxX = Math.max(x0, x1)
  const minY = Math.min(y0, y1)
  const maxY = Math.max(y0, y1)
  const w = maxX - minX + 1
  const h = maxY - minY + 1
  // 圆心取包围盒的几何中心（格子的边为 0..w），像素中心在 x+0.5 处
  const cx = minX + w / 2
  const cy = minY + h / 2
  const rx = w / 2
  const ry = h / 2

  const inside = (x: number, y: number) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false
    const nx = (x + 0.5 - cx) / rx
    const ny = (y + 0.5 - cy) / ry
    return nx * nx + ny * ny <= 1
  }

  // 退化成一个格子/一条线时直接铺满包围盒
  if (maxX - minX < 1 || maxY - minY < 1) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) stamp(doc, x, y, size, value, symX, symY)
    }
    return
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!inside(x, y)) continue
      if (inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1)) continue
      stamp(doc, x, y, size, value, symX, symY)
    }
  }
}

function fillRect(doc: PixelDoc, x: number, y: number, w: number, h: number, value: number) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) put(doc, xx, yy, value)
  }
}

function floodFill(doc: PixelDoc, x: number, y: number, value: number) {
  const target = getPixel(doc, x, y)
  if (target === value) return
  const stack: number[] = [y * doc.width + x]
  const seen = new Uint8Array(doc.width * doc.height)
  while (stack.length) {
    const i = stack.pop()!
    if (seen[i]) continue
    seen[i] = 1
    if (doc.data[i] !== target) continue
    doc.data[i] = value
    const px = i % doc.width
    const py = (i / doc.width) | 0
    if (px > 0) stack.push(i - 1)
    if (px < doc.width - 1) stack.push(i + 1)
    if (py > 0) stack.push(i - doc.width)
    if (py < doc.height - 1) stack.push(i + doc.width)
  }
}

function extractRect(doc: PixelDoc, r: Rect): Uint32Array {
  const out = new Uint32Array(r.w * r.h)
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      out[y * r.w + x] = getPixel(doc, r.x + x, r.y + y)
    }
  }
  return out
}

function blitRect(doc: PixelDoc, data: Uint32Array, w: number, h: number, ox: number, oy: number) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x]
      if (v === 0) continue
      put(doc, ox + x, oy + y, v)
    }
  }
}

type Drag =
  | { kind: 'pan'; startX: number; startY: number; panX: number; panY: number }
  | { kind: 'paint'; lastX: number; lastY: number; erase: boolean; value: number; size: number }
  | {
      kind: 'shape'
      tool: 'line' | 'rect' | 'ellipse'
      startX: number
      startY: number
      base: Uint32Array
      value: number
      size: number
    }
  | { kind: 'marquee'; startX: number; startY: number }
  | {
      kind: 'move'
      base: Uint32Array
      floating: Uint32Array
      w: number
      h: number
      startX: number
      startY: number
      origX: number
      origY: number
    }

export function CanvasStage({ children }: { children?: ReactNode }) {
  const doc = useEditor((s) => s.doc)
  const rev = useEditor((s) => s.rev)
  const zoom = useEditor((s) => s.zoom)
  const tool = useEditor((s) => s.tool)
  const color = useEditor((s) => s.color)
  const brushSize = useEditor((s) => s.brushSize)
  const showGrid = useEditor((s) => s.showGrid)
  const showRef = useEditor((s) => s.showRef)
  const refOpacity = useEditor((s) => s.refOpacity)
  const symmetryX = useEditor((s) => s.symmetryX)
  const symmetryY = useEditor((s) => s.symmetryY)
  const selection = useEditor((s) => s.selection)
  const refCanvas = useEditor((s) => s.refCanvas)
  const zoomRequest = useEditor((s) => s.zoomRequest)

  const wrapRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const docCanvasRef = useRef<HTMLCanvasElement>(null)
  const refCanvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)

  const [pan, setPan] = useState({ x: 0, y: 0 })
  const cursorCell = useEditor((s) => s.cursor)
  const [spaceDown, setSpaceDown] = useState(false)
  const [peek, setPeek] = useState(false)
  const drag = useRef<Drag | null>(null)
  const rafRef = useRef(0)
  const panRef = useRef(pan)
  panRef.current = pan

  const bumpLater = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      useEditor.getState().bump()
    })
  }, [])

  const fit = useCallback(() => {
    const el = wrapRef.current
    if (!el) return
    const cw = el.clientWidth
    const ch = el.clientHeight
    const s = Math.min((cw - 96) / doc.width, (ch - 96) / doc.height)
    const z = s >= 2 ? Math.floor(s) : Math.max(MIN_ZOOM, Math.round(s * 10) / 10)
    useEditor.getState().setZoom(z)
    setPan({ x: Math.round((cw - doc.width * z) / 2), y: Math.round((ch - doc.height * z) / 2) })
  }, [doc.width, doc.height])

  useLayoutEffect(() => {
    fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.width, doc.height])

  useEffect(() => {
    const onResize = () => {
      const el = wrapRef.current
      if (!el) return
      setPan((p) => {
        const w = doc.width * zoom
        const h = doc.height * zoom
        const x = Math.min(el.clientWidth - 40, Math.max(40 - w, p.x))
        const y = Math.min(el.clientHeight - 40, Math.max(40 - h, p.y))
        return { x, y }
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [doc.width, doc.height, zoom])

  // 视图指令
  useEffect(() => {
    const { type, value } = zoomRequest
    const el = wrapRef.current
    if (!el) return
    const apply = (next: number, anchorX = el.clientWidth / 2, anchorY = el.clientHeight / 2) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
      const old = useEditor.getState().zoom
      const cx = (anchorX - panRef.current.x) / old
      const cy = (anchorY - panRef.current.y) / old
      useEditor.getState().setZoom(z)
      setPan({ x: Math.round(anchorX - cx * z), y: Math.round(anchorY - cy * z) })
    }
    if (type === 'fit') fit()
    else if (type === 'actual') apply(1)
    else if (type === 'in') apply(useEditor.getState().zoom * 1.6)
    else if (type === 'out') apply(useEditor.getState().zoom / 1.6)
    else if (type === 'set' && value) apply(value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomRequest.nonce])

  // 文档上屏
  useEffect(() => {
    const canvas = docCanvasRef.current
    if (!canvas) return
    canvas.width = doc.width
    canvas.height = doc.height
    const ctx = canvas.getContext('2d')!
    ctx.putImageData(docToImageData(doc), 0, 0)
  }, [doc, rev])

  // 参考层
  useEffect(() => {
    const canvas = refCanvasRef.current
    if (!canvas) return
    canvas.width = doc.width
    canvas.height = doc.height
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, doc.width, doc.height)
    if (refCanvas) {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(refCanvas, 0, 0, doc.width, doc.height)
    }
  }, [refCanvas, doc, rev])

  // 覆盖层：网格 / 光标 / 选区
  useEffect(() => {
    const canvas = overlayRef.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = doc.width * zoom
    const h = doc.height * zoom
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(h * dpr))
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    if (showGrid && zoom >= 6) {
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(27,26,23,0.085)'
      ctx.beginPath()
      for (let x = 1; x < doc.width; x++) {
        const px = Math.round(x * zoom) + 0.5
        ctx.moveTo(px, 0)
        ctx.lineTo(px, h)
      }
      for (let y = 1; y < doc.height; y++) {
        const py = Math.round(y * zoom) + 0.5
        ctx.moveTo(0, py)
        ctx.lineTo(w, py)
      }
      ctx.stroke()
    }

    if (selection) {
      const x = Math.round(selection.x * zoom) + 0.5
      const y = Math.round(selection.y * zoom) + 0.5
      const sw = Math.round(selection.w * zoom)
      const sh = Math.round(selection.h * zoom)
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.strokeRect(x, y, sw, sh)
      ctx.setLineDash([4, 4])
      ctx.strokeStyle = 'rgba(27,26,23,0.9)'
      ctx.strokeRect(x, y, sw, sh)
      ctx.setLineDash([])
    }

    if (cursorCell && !drag.current) {
      const n = tool === 'pencil' || tool === 'eraser' ? brushSize : 1
      const off = Math.floor((n - 1) / 2)
      const x = Math.round((cursorCell.x - off) * zoom) + 0.5
      const y = Math.round((cursorCell.y - off) * zoom) + 0.5
      const s = Math.round(n * zoom)
      if (tool === 'pencil' || tool === 'bucket' || tool === 'line' || tool === 'rect' || tool === 'ellipse') {
        const c = parseHex(color)
        if (c) {
          ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},0.32)`
          ctx.fillRect(x, y, s, s)
        }
      }
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(27,26,23,0.65)'
      ctx.strokeRect(x, y, s, s)
    }
  }, [doc, zoom, showGrid, selection, cursorCell, tool, brushSize, color, rev])

  const cellFromEvent = (e: ReactPointerEvent) => {
    const canvas = docCanvasRef.current
    if (!canvas) return null
    const r = canvas.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * doc.width)
    const y = Math.floor(((e.clientY - r.top) / r.height) * doc.height)
    return { x, y }
  }

  const beginPaint = (x: number, y: number, erase: boolean) => {
    const c = parseHex(color)
    if (!c) return
    const value = erase ? 0 : pack(c as RGB, 255)
    history.begin(doc, erase ? '擦除' : '绘制')
    drag.current = { kind: 'paint', lastX: x, lastY: y, erase, value, size: brushSize }
    stamp(doc, x, y, brushSize, value, symmetryX, symmetryY)
    bumpLater()
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button === 1 || spaceDown) {
      e.preventDefault()
      drag.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y }
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0 && e.button !== 2) return
    const cell = cellFromEvent(e)
    if (!cell) return
    const { x, y } = cell
    const erase = e.button === 2 || tool === 'eraser'
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)

    if (tool === 'eyedropper' || e.altKey) {
      const v = getPixel(doc, x, y)
      if ((v >>> 24) > 0) {
        const c = { r: v & 255, g: (v >>> 8) & 255, b: (v >>> 16) & 255 }
        useEditor.getState().setColor(`#${c.r.toString(16).padStart(2, '0')}${c.g.toString(16).padStart(2, '0')}${c.b.toString(16).padStart(2, '0')}`)
      } else if (refCanvas) {
        const ctx = refCanvas.getContext('2d', { willReadFrequently: true })
        const px = ctx?.getImageData(x, y, 1, 1).data
        if (px && px[3] > 0) {
          useEditor.getState().setColor(`#${px[0].toString(16).padStart(2, '0')}${px[1].toString(16).padStart(2, '0')}${px[2].toString(16).padStart(2, '0')}`)
        }
      }
      return
    }

    if (tool === 'bucket') {
      const c = parseHex(color)
      if (!c) return
      history.begin(doc, '填充')
      floodFill(doc, x, y, erase ? 0 : pack(c, 255))
      if (history.commit(doc)) useEditor.getState().syncHistory()
      useEditor.getState().bump()
      return
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      const c = parseHex(color)
      if (!c) return
      history.begin(doc, tool === 'line' ? '直线' : tool === 'rect' ? '矩形' : '圆形')
      drag.current = {
        kind: 'shape',
        tool,
        startX: x,
        startY: y,
        base: doc.data.slice(),
        value: erase ? 0 : pack(c, 255),
        size: brushSize,
      }
      stamp(doc, x, y, brushSize, erase ? 0 : pack(c, 255), symmetryX, symmetryY)
      bumpLater()
      return
    }

    if (tool === 'select') {
      const sel = useEditor.getState().selection
      if (sel && x >= sel.x && y >= sel.y && x < sel.x + sel.w && y < sel.y + sel.h) {
        history.begin(doc, '移动选区')
        const floating = extractRect(doc, sel)
        const base = doc.data.slice()
        fillRect(doc, sel.x, sel.y, sel.w, sel.h, 0)
        blitRect(doc, floating, sel.w, sel.h, sel.x, sel.y)
        drag.current = {
          kind: 'move',
          base,
          floating,
          w: sel.w,
          h: sel.h,
          startX: x,
          startY: y,
          origX: sel.x,
          origY: sel.y,
        }
        bumpLater()
      } else {
        drag.current = { kind: 'marquee', startX: x, startY: y }
        useEditor.getState().setSelection(null)
      }
      return
    }

    beginPaint(x, y, erase)
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const cell = cellFromEvent(e)
    const prev = useEditor.getState().cursor
    if (cell) {
      if (!prev || prev.x !== cell.x || prev.y !== cell.y) useEditor.getState().setCursor(cell)
    } else if (prev) {
      useEditor.getState().setCursor(null)
    }
    const d = drag.current
    if (!d || !cell) return
    if (d.kind === 'pan') {
      setPan({ x: d.panX + (e.clientX - d.startX), y: d.panY + (e.clientY - d.startY) })
      return
    }
    if (d.kind === 'paint') {
      if (cell.x === d.lastX && cell.y === d.lastY) return
      lineTo(d.lastX, d.lastY, cell.x, cell.y, (x, y) => {
        stamp(doc, x, y, d.size, d.value, symmetryX, symmetryY)
      })
      d.lastX = cell.x
      d.lastY = cell.y
      bumpLater()
      return
    }
    if (d.kind === 'shape') {
      doc.data.set(d.base)
      if (d.tool === 'line') {
        lineTo(d.startX, d.startY, cell.x, cell.y, (x, y) => stamp(doc, x, y, d.size, d.value, symmetryX, symmetryY))
      } else if (d.tool === 'ellipse') {
        ellipseOutline(doc, d.startX, d.startY, cell.x, cell.y, d.size, d.value, symmetryX, symmetryY)
      } else {
        const x0 = Math.min(d.startX, cell.x)
        const y0 = Math.min(d.startY, cell.y)
        const x1 = Math.max(d.startX, cell.x)
        const y1 = Math.max(d.startY, cell.y)
        for (let x = x0; x <= x1; x++) {
          stamp(doc, x, y0, d.size, d.value, symmetryX, symmetryY)
          stamp(doc, x, y1, d.size, d.value, symmetryX, symmetryY)
        }
        for (let y = y0; y <= y1; y++) {
          stamp(doc, x0, y, d.size, d.value, symmetryX, symmetryY)
          stamp(doc, x1, y, d.size, d.value, symmetryX, symmetryY)
        }
      }
      bumpLater()
      return
    }
    if (d.kind === 'marquee') {
      const x = Math.min(d.startX, cell.x)
      const y = Math.min(d.startY, cell.y)
      const w = Math.abs(cell.x - d.startX) + 1
      const h = Math.abs(cell.y - d.startY) + 1
      useEditor.getState().setSelection({ x, y, w, h })
      return
    }
    if (d.kind === 'move') {
      const dx = cell.x - d.startX
      const dy = cell.y - d.startY
      doc.data.set(d.base)
      blitRect(doc, d.floating, d.w, d.h, d.origX + dx, d.origY + dy)
      useEditor.getState().setSelection({ x: d.origX + dx, y: d.origY + dy, w: d.w, h: d.h })
      bumpLater()
    }
  }

  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.kind === 'paint' || d.kind === 'shape' || d.kind === 'move') {
      if (history.commit(doc)) {
        bumpLater()
      }
      useEditor.getState().syncHistory()
    }
  }

  // 滚轮缩放（必须用非 passive 监听）
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const ax = e.clientX - rect.left
      const ay = e.clientY - rect.top
      const old = useEditor.getState().zoom
      const factor = Math.exp(-e.deltaY * 0.0016)
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, old * factor))
      if (Math.abs(z - old) < 0.0001) return
      const cx = (ax - panRef.current.x) / old
      const cy = (ay - panRef.current.y) / old
      useEditor.getState().setZoom(z)
      setPan({ x: Math.round(ax - cx * z), y: Math.round(ay - cy * z) })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // 空格平移 / 按住 \ 看原图
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || useEditor.getState().modal) return
      if (e.code === 'Space') {
        e.preventDefault()
        setSpaceDown(true)
      }
      if (e.key === '\\') {
        e.preventDefault()
        setPeek(true)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
      if (e.key === '\\') setPeek(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const cursor =
    spaceDown ? 'grab' : tool === 'eyedropper' ? 'copy' : tool === 'select' ? 'crosshair' : 'crosshair'

  return (
    <div
      ref={wrapRef}
      className="stage-wrap"
      data-panning={spaceDown || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => useEditor.getState().setCursor(null)}
      onContextMenu={(e) => e.preventDefault()}
      style={{ cursor }}
    >
      <div
        ref={frameRef}
        className="stage-frame"
        data-peek={peek || undefined}
        style={{
          left: pan.x,
          top: pan.y,
          width: doc.width * zoom,
          height: doc.height * zoom,
        }}
      >
        <canvas
          ref={refCanvasRef}
          className="layer-ref"
          style={{ '--ref-opacity': showRef && refCanvas ? refOpacity : 0 } as CSSProperties}
        />
        <canvas ref={docCanvasRef} className="layer-doc" />
        <canvas ref={overlayRef} className="layer-overlay" />
      </div>
      {children}
    </div>
  )
}
