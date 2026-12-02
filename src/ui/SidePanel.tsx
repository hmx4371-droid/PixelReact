import { useEffect, useRef, useState } from 'react'
import { HexColorPicker } from 'react-colorful'
import { parseHex, toHex } from '../core/color'
import { flipDoc, rotateDoc, usedColors } from '../core/doc'
import {
  addToPalette,
  parseGpl,
  parseHexList,
  toGpl,
  toHexList,
} from '../core/palette'
import { history, useEditor } from '../state/editorStore'
import { downloadBlob } from '../export/raster'
import { Button, Checkbox, IconButton, Slider } from './controls'

export function SidePanel() {
  const doc = useEditor((s) => s.doc)
  const rev = useEditor((s) => s.rev)
  const color = useEditor((s) => s.color)
  const setColor = useEditor((s) => s.setColor)
  const brushSize = useEditor((s) => s.brushSize)
  const setBrushSize = useEditor((s) => s.setBrushSize)
  const setPalette = useEditor((s) => s.setPalette)
  const showRef = useEditor((s) => s.showRef)
  const toggleRef = useEditor((s) => s.toggleRef)
  const refOpacity = useEditor((s) => s.refOpacity)
  const setRefOpacity = useEditor((s) => s.setRefOpacity)
  const refCanvas = useEditor((s) => s.refCanvas)
  const symmetryX = useEditor((s) => s.symmetryX)
  const symmetryY = useEditor((s) => s.symmetryY)
  const toggleSymmetry = useEditor((s) => s.toggleSymmetry)
  const toastMsg = useEditor((s) => s.toastMsg)
  const replaceDoc = useEditor((s) => s.replaceDoc)
  const setDocSize = useEditor((s) => s.setDocSize)
  const undoDepth = useEditor((s) => s.undoDepth)

  const [hexDraft, setHexDraft] = useState(color)
  const [w, setW] = useState(doc.width)
  const [h, setH] = useState(doc.height)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => setHexDraft(color), [color])
  useEffect(() => {
    setW(doc.width)
    setH(doc.height)
  }, [doc.width, doc.height])

  const commitHex = (value: string) => {
    const rgb = parseHex(value)
    if (!rgb) {
      setHexDraft(color)
      return
    }
    setColor(toHex(rgb))
  }

  const applySize = () => {
    if (w === doc.width && h === doc.height) return
    setDocSize(w, h)
    toastMsg(`画布已调整为 ${w} × ${h}`)
  }

  const doFlip = (axis: 'x' | 'y') => {
    history.begin(doc, axis === 'x' ? '水平翻转' : '垂直翻转')
    flipDoc(doc, axis)
    if (history.commit(doc)) useEditor.getState().syncHistory()
    useEditor.getState().bump()
  }

  const doRotate = () => {
    replaceDoc(rotateDoc(doc), refCanvas)
    toastMsg('已顺时针旋转 90°')
  }

  const importPalette = async (file: File) => {
    const text = await file.text()
    const colors = /^GIMP Palette/i.test(text) ? parseGpl(text) : parseHexList(text)
    if (!colors.length) {
      toastMsg('没有解析到颜色')
      return
    }
    const merged = [...doc.palette]
    for (const c of colors) {
      if (!merged.includes(c)) merged.push(c)
    }
    setPalette(merged)
    toastMsg(`载入 ${colors.length} 色`)
  }

  const savePalette = (kind: 'hex' | 'gpl') => {
    const name = (doc.meta.name || 'palette').replace(/\s+/g, '-')
    if (kind === 'hex') {
      downloadBlob(new Blob([toHexList(doc.palette)], { type: 'text/plain' }), `${name}.hex`)
    } else {
      downloadBlob(new Blob([toGpl(doc.palette, doc.meta.name)], { type: 'text/plain' }), `${name}.gpl`)
    }
  }

  const source = doc.meta.source

  return (
    <aside className="side-panel">
      <section className="panel-section">
        <div className="panel-title">
          <span>颜色</span>
          <span className="hint">{brushSize}px</span>
        </div>
        <div className="color-head">
          <div className="color-preview">
            <span style={{ background: color }} />
          </div>
          <input
            className="hex-input"
            value={hexDraft}
            spellCheck={false}
            onChange={(e) => setHexDraft(e.target.value)}
            onBlur={() => commitHex(hexDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitHex(hexDraft)
                ;(e.target as HTMLInputElement).blur()
              }
            }}
          />
        </div>
        <div className="picker-box">
          <HexColorPicker color={color} onChange={setColor} />
        </div>
        <div className="field-row">
          <label>笔头</label>
          <div style={{ flex: 1 }}>
            <Slider value={brushSize} min={1} max={8} step={1} onChange={setBrushSize} />
          </div>
        </div>
      </section>

      <section className="panel-section">
        <div className="panel-title">
          <span>调色板</span>
          <span className="hint">{doc.palette.length} 色</span>
        </div>
        <div className="swatch-grid">
          {doc.palette.map((hex) => (
            <button
              key={hex}
              className="swatch"
              data-active={hex.toLowerCase() === color.toLowerCase()}
              title={`${hex} · 右键删除`}
              onClick={() => setColor(hex)}
              onContextMenu={(e) => {
                e.preventDefault()
                if (doc.palette.length <= 1) return
                setPalette(doc.palette.filter((c) => c !== hex))
              }}
            >
              <span style={{ background: hex }} />
            </button>
          ))}
          <button
            className="swatch-add"
            title="把当前颜色加入调色板"
            onClick={() => setPalette(addToPalette(doc.palette, color))}
          >
            +
          </button>
        </div>
        <div className="panel-actions">
          <Button size="sm" variant="outline" onClick={() => setPalette(usedColors(doc, 256))}>
            从画布提取
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            载入
          </Button>
          <Button size="sm" variant="outline" onClick={() => savePalette('hex')}>
            .hex
          </Button>
          <Button size="sm" variant="outline" onClick={() => savePalette('gpl')}>
            .gpl
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".hex,.gpl,.txt,text/plain"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importPalette(f)
            e.target.value = ''
          }}
        />
      </section>

      <section className="panel-section">
        <div className="panel-title">
          <span>画布</span>
          <span className="hint">
            {doc.width}×{doc.height}
          </span>
        </div>
        <div className="field-row">
          <label>尺寸</label>
          <div className="dim-inputs" style={{ flex: 1 }}>
            <input
              className="num-input"
              type="number"
              min={1}
              max={512}
              value={w}
              onChange={(e) => setW(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
            />
            <span className="times">×</span>
            <input
              className="num-input"
              type="number"
              min={1}
              max={512}
              value={h}
              onChange={(e) => setH(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
            />
            <Button size="sm" variant="outline" onClick={applySize}>
              应用
            </Button>
          </div>
        </div>
        <div className="field-row">
          <label>变换</label>
          <div style={{ display: 'flex', gap: 2 }}>
            <IconButton icon="flipX" label="水平翻转" size="sm" onClick={() => doFlip('x')} />
            <IconButton icon="flipY" label="垂直翻转" size="sm" onClick={() => doFlip('y')} />
            <IconButton icon="rotate" label="旋转 90°" size="sm" onClick={doRotate} />
          </div>
          <div style={{ flex: 1 }} />
          <Checkbox checked={symmetryX} onChange={() => toggleSymmetry('x')} label="左右对称" />
        </div>
        <div className="field-row" style={{ marginBottom: 0 }}>
          <label />
          <div style={{ flex: 1 }} />
          <Checkbox checked={symmetryY} onChange={() => toggleSymmetry('y')} label="上下对称" />
        </div>
      </section>

      <section className="panel-section">
        <div className="panel-title">
          <span>参考图</span>
          {source ? <span className="hint">{source.grid.scale}×</span> : null}
        </div>
        {refCanvas ? (
          <>
            <Checkbox checked={showRef} onChange={toggleRef} label="叠加显示原图" />
            <div className="field-row" style={{ marginTop: 6, marginBottom: 4 }}>
              <label>透明</label>
              <div style={{ flex: 1 }}>
                <Slider
                  value={refOpacity}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onChange={setRefOpacity}
                  disabled={!showRef}
                />
              </div>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)' }}>
                {Math.round(refOpacity * 100)}%
              </span>
            </div>
            <div className="panel-note">
              {source ? `${source.fileName} · ${source.grid.cols}×${source.grid.rows}` : '按住 \\ 可随时对比原图'}
            </div>
          </>
        ) : (
          <div className="panel-note">导入图片后，原图会作为参考层保留，方便逐像素对照。</div>
        )}
      </section>

      <div style={{ flex: 1 }} />
      <div style={{ padding: '10px 12px 14px', fontSize: 10, color: 'var(--ink-3)', lineHeight: 1.7 }}>
        图片只在本地浏览器中处理，不会上传。
        <br />
        画布 {doc.width} × {doc.height} · 撤销记录 {undoDepth} 步
      </div>
    </aside>
  )
}
