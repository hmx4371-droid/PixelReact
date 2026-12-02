import { useEffect, useMemo, useRef, useState } from 'react'
import { parseHex } from '../core/color'
import { toGpl, toHexList } from '../core/palette'
import { canvasToBlob, copyPngToClipboard, downloadBlob, renderToCanvas, sanitizeName } from '../export/raster'
import { serializeProject } from '../export/project'
import { docToSvg } from '../export/svg'
import { useEditor } from '../state/editorStore'
import { Button, Checkbox, Modal, Segmented, Slider } from '../ui/controls'

type Format = 'png' | 'webp' | 'jpeg' | 'svg'

const FORMATS: { value: Format; label: string; note: string }[] = [
  { value: 'png', label: 'PNG', note: '无损 · 支持透明' },
  { value: 'webp', label: 'WebP', note: '体积小 · 支持透明' },
  { value: 'jpeg', label: 'JPEG', note: '有损 · 需衬底' },
  { value: 'svg', label: 'SVG', note: '矢量 · 可缩放' },
]

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc)
  const rev = useEditor((s) => s.rev)
  const refCanvas = useEditor((s) => s.refCanvas)
  const toastMsg = useEditor((s) => s.toastMsg)

  const source = doc.meta.source
  const defaultScale = source && source.grid.scale >= 1 ? Math.round(source.grid.scale) : 8

  const [format, setFormat] = useState<Format>('png')
  const [scale, setScale] = useState(defaultScale)
  const [background, setBackground] = useState<'transparent' | 'color'>('transparent')
  const [bgColor, setBgColor] = useState(source?.background || '#ffffff')
  const [grid, setGrid] = useState(false)
  const [quality, setQuality] = useState(0.92)
  const [name, setName] = useState(doc.meta.name || 'pixel')
  const [size, setSize] = useState<number | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const blobRef = useRef<Blob | null>(null)

  const outW = Math.max(1, Math.round(doc.width * scale))
  const outH = Math.max(1, Math.round(doc.height * scale))
  const transparent = format === 'svg' ? background === 'transparent' : background === 'transparent' && format !== 'jpeg'

  const options = useMemo(
    () => ({ scale, background: transparent ? ('transparent' as const) : ('color' as const), color: bgColor, grid }),
    [scale, transparent, bgColor, grid],
  )

  const svg = useMemo(
    () =>
      format === 'svg'
        ? docToSvg(doc, { scale, background: transparent ? 'transparent' : 'color', color: bgColor })
        : null,
    [doc, rev, format, scale, transparent, bgColor],
  )

  // 预览
  useEffect(() => {
    const host = previewRef.current
    if (!host) return
    host.innerHTML = ''
    if (format === 'svg' && svg) {
      const img = new Image()
      const blob = new Blob([svg], { type: 'image/svg+xml' })
      const url = URL.createObjectURL(blob)
      img.src = url
      img.style.maxWidth = '100%'
      img.style.maxHeight = '420px'
      img.style.imageRendering = 'pixelated'
      host.appendChild(img)
      return () => URL.revokeObjectURL(url)
    }
    const canvas = renderToCanvas(doc, options)
    canvas.style.maxWidth = '100%'
    canvas.style.maxHeight = '420px'
    canvas.style.width = 'auto'
    canvas.style.height = 'auto'
    host.appendChild(canvas)
  }, [doc, rev, format, options, svg])

  // 预估体积
  useEffect(() => {
    let cancelled = false
    if (outW * outH > 24_000_000) {
      setSize(null)
      return
    }
    const timer = setTimeout(async () => {
      try {
        if (format === 'svg' && svg) {
          const blob = new Blob([svg], { type: 'image/svg+xml' })
          blobRef.current = blob
          if (!cancelled) setSize(blob.size)
          return
        }
        const canvas = renderToCanvas(doc, options)
        const blob = await canvasToBlob(canvas, format === 'svg' ? 'png' : format, quality)
        blobRef.current = blob
        if (!cancelled) setSize(blob.size)
      } catch {
        if (!cancelled) setSize(null)
      }
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [doc, rev, format, options, quality, svg])

  const ext = format === 'jpeg' ? 'jpg' : format

  const doExport = async () => {
    try {
      let blob = blobRef.current
      if (!blob) {
        if (format === 'svg' && svg) blob = new Blob([svg], { type: 'image/svg+xml' })
        else blob = await canvasToBlob(renderToCanvas(doc, options), format === 'svg' ? 'png' : format, quality)
      }
      downloadBlob(blob, `${sanitizeName(name)}_${scale}x.${ext}`)
      toastMsg('已导出')
      onClose()
    } catch {
      toastMsg('导出失败')
    }
  }

  const doCopy = async () => {
    const ok = await copyPngToClipboard(doc, options)
    toastMsg(ok ? 'PNG 已复制到剪贴板' : '当前浏览器不支持复制图片')
  }

  const savePalette = (kind: 'hex' | 'gpl') => {
    const n = sanitizeName(name)
    if (kind === 'hex') {
      downloadBlob(new Blob([toHexList(doc.palette)], { type: 'text/plain' }), `${n}.hex`)
    } else {
      downloadBlob(new Blob([toGpl(doc.palette, doc.meta.name)], { type: 'text/plain' }), `${n}.gpl`)
    }
  }

  const saveProject = () => {
    const text = serializeProject(doc, refCanvas)
    downloadBlob(new Blob([text], { type: 'application/json' }), `${sanitizeName(name)}.pxproj.json`)
    toastMsg('工程已保存')
  }

  return (
    <Modal
      title="导出"
      subtitle={`${doc.width} × ${doc.height} 格 · ${doc.palette.length} 色`}
      onClose={onClose}
      width="min(980px, 94vw)"
      footer={
        <>
          <Button size="sm" variant="outline" onClick={doCopy}>
            复制 PNG
          </Button>
          <Button size="sm" variant="outline" onClick={() => savePalette('hex')}>
            调色板 .hex
          </Button>
          <Button size="sm" variant="outline" onClick={saveProject}>
            保存工程
          </Button>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--ink-3)', fontFamily: 'var(--mono)' }}>
            {outW} × {outH} px{size ? ` · ${formatSize(size)}` : ''}
          </span>
          <Button variant="primary" onClick={doExport} icon="export">
            导出 {ext.toUpperCase()}
          </Button>
        </>
      }
    >
      <div className="export-grid" style={{ height: 'min(620px, calc(100vh - 160px))' }}>
        <div className="export-preview">
          <div ref={previewRef} className="export-preview-host" />
        </div>

        <div className="export-form">
          <div className="control-group">
            <div className="label">格式</div>
            <div className="format-list">
              {FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className="format-item"
                  data-active={format === f.value || undefined}
                  onClick={() => {
                    setFormat(f.value)
                    if (f.value === 'jpeg') setBackground('color')
                  }}
                >
                  <b>{f.label}</b>
                  <span>{f.note}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">
              <span>倍率</span>
              <b>
                {outW} × {outH}
              </b>
            </div>
            <div className="field-row">
              <label>放大</label>
              <Segmented
                value={String(scale)}
                options={['1', '2', '4', '8', '16', '32'].map((v) => ({ value: v, label: `${v}×` }))}
                onChange={(v) => setScale(Number(v))}
              />
            </div>
            <div className="field-row" style={{ marginBottom: 0 }}>
              <label>宽度</label>
              <input
                className="num-input"
                type="number"
                min={1}
                max={8192}
                value={outW}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(8192, Number(e.target.value) || 1))
                  setScale(Math.max(0.1, v / doc.width))
                }}
              />
              <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>px</span>
            </div>
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">背景</div>
            <div className="field-row">
              <label>方式</label>
              <Segmented
                value={background}
                options={[
                  { value: 'transparent', label: '透明' },
                  { value: 'color', label: '纯色' },
                ]}
                onChange={(v) => setBackground(v as 'transparent' | 'color')}
                disabled={format === 'jpeg'}
              />
            </div>
            <div
              className="field-row"
              style={{ marginBottom: 4, opacity: transparent ? 0.45 : 1, pointerEvents: transparent ? 'none' : undefined }}
            >
              <label>颜色</label>
              <input
                type="color"
                value={bgColor}
                onChange={(e) => {
                  setBgColor(e.target.value)
                  setBackground('color')
                }}
                style={{ width: 34, height: 28, padding: 2, border: '1px solid var(--line)', borderRadius: 3, background: 'var(--panel)' }}
              />
              <input
                className="hex-input"
                value={bgColor}
                spellCheck={false}
                onChange={(e) => {
                  const v = e.target.value
                  setBgColor(v)
                  if (parseHex(v)) setBackground('color')
                }}
                style={{ height: 28 }}
              />
            </div>
            {source?.background ? (
              <Button
                size="sm"
                variant="outline"
                disabled={transparent}
                onClick={() => { setBgColor(source.background); setBackground('color') }}
              >
                用原图背景色
              </Button>
            ) : null}
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">细节</div>
            {format !== 'svg' ? (
              <Checkbox checked={grid} onChange={setGrid} label="叠加网格线（展示用）" />
            ) : null}
            {format === 'webp' || format === 'jpeg' ? (
              <div className="field-row" style={{ marginTop: 6, marginBottom: 0 }}>
                <label>质量</label>
                <div style={{ flex: 1 }}>
                  <Slider value={quality} min={0.5} max={1} step={0.01} onChange={setQuality} />
                </div>
                <span style={{ width: 30, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11 }}>
                  {Math.round(quality * 100)}
                </span>
              </div>
            ) : null}
            <div className="field-row" style={{ marginTop: 8, marginBottom: 0 }}>
              <label>文件名</label>
              <input
                className="hex-input"
                style={{ height: 28, fontFamily: 'var(--font)', textTransform: 'none' }}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
