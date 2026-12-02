import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { GridGuess } from './detectGrid'
import { autoDetect, buildImport, docToCanvas, suggestMaxColors, type ImportResult, type ImportSettings } from './pipeline'
import type { SampleMode } from './sample'
import { toHex } from '../core/color'
import { useEditor, readImageFile } from '../state/editorStore'
import { Button, Checkbox, Modal, Segmented, Slider, StatLine } from '../ui/controls'

interface Loaded {
  bitmap: ImageBitmap
  img: ImageData
  name: string
}

const SAMPLE_OPTIONS: { value: SampleMode; label: string }[] = [
  { value: 'center', label: '中心' },
  { value: 'median', label: '中值' },
  { value: 'mode', label: '众数' },
  { value: 'average', label: '均值' },
]

export function ImportDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [settings, setSettings] = useState<ImportSettings | null>(null)
  const [autoGrid, setAutoGrid] = useState<GridGuess | null>(null)
  const [suggest, setSuggest] = useState(16)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const leftRef = useRef<HTMLCanvasElement>(null)
  const rightRef = useRef<HTMLCanvasElement>(null)
  const baseRef = useRef<HTMLCanvasElement | null>(null)
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  const replaceDoc = useEditor((s) => s.replaceDoc)
  const setPalette = useEditor((s) => s.setPalette)
  const setColor = useEditor((s) => s.setColor)
  const toastMsg = useEditor((s) => s.toastMsg)

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    setError(null)
    readImageFile(file)
      .then(({ bitmap, img }) => {
        if (cancelled) return
        const { grid, settings: auto } = autoDetect(img)
        let next = auto
        if (grid.pitchX === 1 && Math.max(img.width, img.height) > 256) {
          const guess = Math.max(2, Math.round(Math.max(img.width, img.height) / 64))
          next = {
            ...auto,
            cols: Math.max(2, Math.floor(img.width / guess)),
            rows: Math.max(2, Math.floor(img.height / guess)),
            pitchX: guess,
            pitchY: guess,
            offsetX: 0,
            offsetY: 0,
          }
        }
        next.cols = Math.min(512, Math.max(1, next.cols))
        next.rows = Math.min(512, Math.max(1, next.rows))
        const suggest = suggestMaxColors(img, { ...grid, cols: next.cols, rows: next.rows, pitchX: next.pitchX, pitchY: next.pitchY, offsetX: next.offsetX, offsetY: next.offsetY }, next.sample, next.radius)
        next = { ...next, maxColors: suggest }
        setSuggest(suggest)
        setLoaded({ bitmap, img, name: file.name })
        setAutoGrid(grid)
        setSettings(next)
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) {
          setError('无法读取这张图片，换 PNG / JPG / WebP 试试')
          setBusy(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [file])

  // 预览底图
  useEffect(() => {
    if (!loaded) return
    const f = Math.min(1, 900 / Math.max(loaded.img.width, loaded.img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(loaded.img.width * f))
    canvas.height = Math.max(1, Math.round(loaded.img.height * f))
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = f < 1
    ctx.drawImage(loaded.bitmap, 0, 0, canvas.width, canvas.height)
    baseRef.current = canvas
  }, [loaded])

  // 结果计算（轻微防抖）
  useEffect(() => {
    if (!loaded || !settings) return
    setBusy(true)
    const timer = setTimeout(() => {
      try {
        const r = buildImport(loaded.img, loaded.bitmap, settings, loaded.name)
        setResult(r)
        setError(null)
      } catch (err) {
        console.error(err)
        setError('识别失败，请调整网格参数')
      } finally {
        setBusy(false)
      }
    }, 50)
    return () => clearTimeout(timer)
  }, [loaded, settings])

  // 预览绘制
  useEffect(() => {
    const base = baseRef.current
    const left = leftRef.current
    const right = rightRef.current
    if (!base || !left || !right || !settings) return
    const f = base.width / Math.max(1, (loaded?.img.width ?? 1))

    left.width = base.width
    left.height = base.height
    const lctx = left.getContext('2d')!
    lctx.clearRect(0, 0, left.width, left.height)
    lctx.drawImage(base, 0, 0)

    const px0 = settings.offsetX * f
    const py0 = settings.offsetY * f
    const stepPx = settings.pitchX * f
    lctx.lineWidth = 1
    lctx.beginPath()
    if (stepPx >= 4) {
      lctx.strokeStyle = 'rgba(27,26,23,0.13)'
      for (let c = 0; c <= settings.cols; c++) {
        const x = Math.round((settings.offsetX + c * settings.pitchX) * f) + 0.5
        lctx.moveTo(x, 0)
        lctx.lineTo(x, left.height)
      }
      for (let r = 0; r <= settings.rows; r++) {
        const y = Math.round((settings.offsetY + r * settings.pitchY) * f) + 0.5
        lctx.moveTo(0, y)
        lctx.lineTo(left.width, y)
      }
      lctx.stroke()
    }
    // 每 8 格加一条主线，便于核对格数
    lctx.beginPath()
    lctx.strokeStyle = 'rgba(27,26,23,0.30)'
    for (let c = 0; c <= settings.cols; c += 8) {
      const x = Math.round((settings.offsetX + c * settings.pitchX) * f) + 0.5
      lctx.moveTo(x, 0)
      lctx.lineTo(x, left.height)
    }
    for (let r = 0; r <= settings.rows; r += 8) {
      const y = Math.round((settings.offsetY + r * settings.pitchY) * f) + 0.5
      lctx.moveTo(0, y)
      lctx.lineTo(left.width, y)
    }
    lctx.stroke()
    lctx.lineWidth = 2
    lctx.strokeStyle = '#c2410c'
    lctx.strokeRect(
      Math.round(px0) + 0.5,
      Math.round(py0) + 0.5,
      Math.round(settings.cols * settings.pitchX * f),
      Math.round(settings.rows * settings.pitchY * f),
    )

    right.width = base.width
    right.height = base.height
    const rctx = right.getContext('2d')!
    rctx.clearRect(0, 0, right.width, right.height)
    if (result) {
      const crop = result.stats.cropped
      const docCanvas = docToCanvas(result.doc)
      const dx = (settings.offsetX + (crop?.x ?? 0) * settings.pitchX) * f
      const dy = (settings.offsetY + (crop?.y ?? 0) * settings.pitchY) * f
      const dw = result.doc.width * settings.pitchX * f
      const dh = result.doc.height * settings.pitchY * f
      rctx.imageSmoothingEnabled = false
      rctx.drawImage(docCanvas, dx, dy, dw, dh)
      rctx.lineWidth = 2
      rctx.strokeStyle = 'rgba(194,65,12,0.55)'
      rctx.strokeRect(dx + 0.5, dy + 0.5, dw, dh)
    }
  }, [settings, result, loaded])

  const scale = useMemo(() => {
    if (!loaded) return 1
    return Math.min(1, 900 / Math.max(loaded.img.width, loaded.img.height))
  }, [loaded])

  const onLeftDown = (e: ReactPointerEvent) => {
    if (!settings || e.button !== 0) return
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: settings.offsetX,
      oy: settings.offsetY,
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onLeftMove = (e: ReactPointerEvent) => {
    const d = dragRef.current
    const canvas = leftRef.current
    if (!d || !canvas || !settings) return
    const rect = canvas.getBoundingClientRect()
    // rect.width / canvas.width = 每个预览像素占多少 CSS px
    // 再除以 scale 得到每个原图像素占多少 CSS px
    const k = (scale * canvas.width) / Math.max(1, rect.width)
    const dx = (e.clientX - d.x) * k
    const dy = (e.clientY - d.y) * k
    setSettings({
      ...settings,
      offsetX: Math.round((d.ox + dx) * 2) / 2,
      offsetY: Math.round((d.oy + dy) * 2) / 2,
    })
  }

  const resetAuto = () => {
    if (!autoGrid) return
    setSettings(autoDetect(loaded!.img).settings)
  }

  const patch = (partial: Partial<ImportSettings>) => {
    if (!settings) return
    setSettings({ ...settings, ...partial })
  }

  const setCols = (cols: number) => {
    if (!settings || !loaded) return
    const pitch = (loaded.img.width - settings.offsetX) / Math.max(1, cols)
    setSettings({ ...settings, cols, pitchX: pitch })
  }

  const setRows = (rows: number) => {
    if (!settings || !loaded) return
    const pitch = (loaded.img.height - settings.offsetY) / Math.max(1, rows)
    setSettings({ ...settings, rows, pitchY: pitch })
  }

  const setPitchX = (pitch: number) => {
    if (!settings || !loaded) return
    const cols = Math.floor((loaded.img.width - settings.offsetX) / Math.max(0.5, pitch))
    setSettings({ ...settings, pitchX: pitch, cols: Math.max(1, Math.min(512, cols)) })
  }

  const setPitchY = (pitch: number) => {
    if (!settings || !loaded) return
    const rows = Math.floor((loaded.img.height - settings.offsetY) / Math.max(0.5, pitch))
    setSettings({ ...settings, pitchY: pitch, rows: Math.max(1, Math.min(512, rows)) })
  }

  const doImport = () => {
    if (!result) return
    replaceDoc(result.doc, result.reference)
    const bg = result.background
    const first =
      bg && toHex(bg) === result.doc.palette[0]
        ? result.doc.palette[1] ?? result.doc.palette[0]
        : result.doc.palette[0]
    setColor(first ?? '#1b1b19')
    toastMsg(`已导入 ${result.doc.width} × ${result.doc.height}，${result.doc.palette.length} 色`)
    onClose()
  }

  const importPaletteOnly = () => {
    if (!result) return
    setPalette(result.doc.palette)
    toastMsg(`已导入 ${result.doc.palette.length} 色调色板`)
    onClose()
  }

  const confidence = autoGrid?.confidence ?? 0
  const pitchText = settings ? Number(settings.pitchX.toFixed(2)) : 0

  return (
    <Modal
      title="导入图片"
      subtitle={loaded ? `${loaded.name} · ${loaded.img.width} × ${loaded.img.height}` : '读取中'}
      onClose={onClose}
      width="min(1240px, 94vw)"
      footer={
        <>
          <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>
            {busy ? '识别中…' : error ? error : '调整网格时可拖动左侧预览'}
          </span>
          <span style={{ flex: 1 }} />
          <Button variant="outline" onClick={importPaletteOnly} disabled={!result}>
            仅导入调色板
          </Button>
          <Button variant="primary" onClick={doImport} disabled={!result}>
            导入到画布
          </Button>
        </>
      }
    >
      <div className="import-body" style={{ height: 'min(700px, calc(100vh - 150px))' }}>
        <div className="preview-area">
          <div className="preview-pair">
            <div className="preview-cell">
              <div className="preview-label">
                <span>原图 · 网格叠加</span>
                <span>拖动可调整偏移</span>
              </div>
              <div className="preview-canvas-wrap">
                <canvas
                  ref={leftRef}
                  onPointerDown={onLeftDown}
                  onPointerMove={onLeftMove}
                  onPointerUp={() => (dragRef.current = null)}
                  style={{ cursor: 'move', touchAction: 'none' }}
                />
              </div>
            </div>
            <div className="preview-cell">
              <div className="preview-label">
                <span>重绘结果</span>
                <span>{busy ? '计算中…' : result ? `${result.stats.colors} 色` : ''}</span>
              </div>
              <div className="preview-canvas-wrap">
                <canvas ref={rightRef} />
              </div>
            </div>
          </div>
          <div className="preview-meta">
            <span>
              网格 <b>{settings ? `${settings.cols} × ${settings.rows}` : '—'}</b>
            </span>
            <span>
              格宽 <b>{pitchText}px</b>
            </span>
            <span>
              放大 <b>{settings ? `${Number(settings.pitchX.toFixed(1))}×` : '—'}</b>
            </span>
            <span>
              调色板 <b>{result ? `${result.stats.colors} 色` : '—'}</b>
            </span>
            <span>
              最大色差 <b>{result ? result.stats.maxDelta.toFixed(1) : '—'}</b>
            </span>
            <span>
              <span className="badge" data-tone={confidence < 0.9 ? 'warn' : undefined}>
                {confidence >= 0.97 ? '网格置信度高' : confidence >= 0.85 ? '网格置信度中' : '请核对网格'}
              </span>
            </span>
          </div>
        </div>

        <div className="import-controls">
          <div className="control-group">
            <div className="label">
              <span>网格</span>
              <button
                type="button"
                className="btn"
                data-size="sm"
                style={{ height: 20, fontSize: 10, color: 'var(--accent-ink)' }}
                onClick={resetAuto}
              >
                重新自动识别
              </button>
            </div>
            <div className="field-row">
              <label>列 / 行</label>
              <div className="dim-inputs" style={{ flex: 1 }}>
                <input
                  className="num-input"
                  type="number"
                  min={1}
                  max={512}
                  value={settings?.cols ?? 1}
                  onChange={(e) => setCols(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
                />
                <span className="times">×</span>
                <input
                  className="num-input"
                  type="number"
                  min={1}
                  max={512}
                  value={settings?.rows ?? 1}
                  onChange={(e) => setRows(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
                />
              </div>
            </div>
            <div className="field-row">
              <label>偏移</label>
              <div className="dim-inputs" style={{ flex: 1 }}>
                <input
                  className="num-input"
                  type="number"
                  step={0.5}
                  value={settings?.offsetX ?? 0}
                  onChange={(e) => patch({ offsetX: Math.round((Number(e.target.value) || 0) * 2) / 2 })}
                />
                <span className="times">,</span>
                <input
                  className="num-input"
                  type="number"
                  step={0.5}
                  value={settings?.offsetY ?? 0}
                  onChange={(e) => patch({ offsetY: Math.round((Number(e.target.value) || 0) * 2) / 2 })}
                />
              </div>
            </div>
            <div className="field-row" style={{ marginBottom: 0 }}>
              <label>格宽</label>
              <div className="dim-inputs" style={{ flex: 1 }}>
                <input
                  className="num-input"
                  type="number"
                  step={0.1}
                  min={1}
                  value={settings ? Number(settings.pitchX.toFixed(2)) : 1}
                  onChange={(e) => setPitchX(Number(e.target.value) || 1)}
                />
                <span className="times">,</span>
                <input
                  className="num-input"
                  type="number"
                  step={0.1}
                  min={1}
                  value={settings ? Number(settings.pitchY.toFixed(2)) : 1}
                  onChange={(e) => setPitchY(Number(e.target.value) || 1)}
                />
              </div>
            </div>
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">
              <span>采样</span>
              <b>{Math.round((settings?.radius ?? 0.6) * 100)}%</b>
            </div>
            <Segmented
              value={settings?.sample ?? 'center'}
              options={SAMPLE_OPTIONS}
              onChange={(v) => patch({ sample: v })}
            />
            <div style={{ marginTop: 6 }}>
              <Slider
                value={settings?.radius ?? 0.6}
                min={0.2}
                max={1}
                step={0.05}
                onChange={(v) => patch({ radius: v })}
              />
            </div>
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">
              <span>颜色</span>
              <b>{result ? `${result.stats.colors} 色` : '—'}</b>
            </div>
            <div className="field-row">
              <label>上限</label>
              <Segmented
                value={String(settings?.maxColors ?? 24)}
                options={['8', '16', '24', '32', '48', '64'].map((v) => ({ value: v, label: v }))}
                onChange={(v) => patch({ maxColors: Number(v) })}
              />
            </div>
            <div className="field-row" style={{ marginBottom: 2 }}>
              <label>合并</label>
              <div style={{ flex: 1 }}>
                <Slider
                  value={settings?.threshold ?? 2.3}
                  min={0.5}
                  max={8}
                  step={0.1}
                  onChange={(v) => patch({ threshold: v })}
                />
              </div>
              <span style={{ width: 30, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11 }}>
                {(settings?.threshold ?? 2.3).toFixed(1)}
              </span>
            </div>
            <div className="panel-note">阈值越大合并越狠。噪声图用 2–3，渐变图别超过 1.5。</div>
            {result && settings && result.stats.maxDelta > 10 && settings.maxColors < suggest ? (
              <div className="panel-note" style={{ color: 'var(--ink-2)' }}>
                色差偏大，这张图更适合{' '}
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => patch({ maxColors: suggest })}
                >
                  {suggest} 色
                </button>
              </div>
            ) : null}
          </div>

          <div className="divider" />

          <div className="control-group">
            <div className="label">背景</div>
            <div className="field-row">
              <label>处理</label>
              <Segmented
                value={settings?.background ?? 'transparent'}
                options={[
                  { value: 'transparent', label: '转透明' },
                  { value: 'keep', label: '保留' },
                ]}
                onChange={(v) => patch({ background: v as ImportSettings['background'] })}
              />
            </div>
            {settings?.background === 'transparent' ? (
              <Checkbox
                checked={settings?.crop ?? false}
                onChange={(v) => patch({ crop: v })}
                label="裁到内容边界"
                title="去掉四周多余的透明格"
              />
            ) : null}
            {result?.background ? (
              <div className="panel-note">检测到背景色 {result.background ? `rgb(${result.background.r}, ${result.background.g}, ${result.background.b})` : ''}，覆盖 {Math.round(result.stats.backgroundCoverage * 100)}%</div>
            ) : null}
          </div>

          <div className="divider" />

          <div>
            <StatLine label="输出尺寸" value={result ? `${result.doc.width} × ${result.doc.height}` : '—'} />
            <StatLine
              label="导出倍率"
              value={result ? `${Number(result.stats.sourceScale.toFixed(1))}× → ${Math.round(result.doc.width * result.stats.sourceScale)}px` : '—'}
            />
            <StatLine label="透明格" value={result ? `${countTransparent(result)}` : '—'} />
          </div>
        </div>
      </div>
    </Modal>
  )
}

function countTransparent(result: ImportResult): string {
  let n = 0
  for (let i = 0; i < result.doc.data.length; i++) if ((result.doc.data[i] >>> 24) === 0) n++
  return `${n} / ${result.doc.data.length}`
}
