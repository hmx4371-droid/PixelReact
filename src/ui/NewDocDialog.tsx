import { useState } from 'react'
import { parseHex } from '../core/color'
import { useEditor } from '../state/editorStore'
import { Button, Modal, Segmented } from '../ui/controls'

const PRESETS = [16, 32, 48, 64, 96, 128]

export function NewDocDialog({ onClose }: { onClose: () => void }) {
  const newDoc = useEditor((s) => s.newDoc)
  const [w, setW] = useState(32)
  const [h, setH] = useState(32)
  const [bg, setBg] = useState<'transparent' | 'color'>('transparent')
  const [color, setColor] = useState('#ffffff')

  const create = () => {
    newDoc(Math.min(512, Math.max(1, w)), Math.min(512, Math.max(1, h)), bg === 'color' ? parseHex(color) : null)
    onClose()
  }

  return (
    <Modal
      title="新建画布"
      onClose={onClose}
      width={420}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" onClick={create}>
            创建
          </Button>
        </>
      }
    >
      <div style={{ padding: '16px 18px 18px' }}>
        <div className="control-group">
          <div className="label">预设</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {PRESETS.map((p) => (
              <Button
                key={p}
                size="sm"
                variant="outline"
                active={w === p && h === p}
                style={w === p && h === p ? { borderColor: 'var(--ink)', boxShadow: 'inset 0 0 0 1px var(--ink)' } : undefined}
                onClick={() => {
                  setW(p)
                  setH(p)
                }}
              >
                {p} × {p}
              </Button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="label">尺寸</div>
          <div className="field-row" style={{ marginBottom: 0 }}>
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
            <span style={{ fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>格</span>
          </div>
        </div>

        <div className="control-group" style={{ marginBottom: 0 }}>
          <div className="label">底色</div>
          <div className="field-row" style={{ marginBottom: 6 }}>
            <Segmented
              value={bg}
              options={[
                { value: 'transparent', label: '透明' },
                { value: 'color', label: '纯色' },
              ]}
              onChange={(v) => setBg(v as 'transparent' | 'color')}
            />
            {bg === 'color' ? (
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                style={{ width: 34, height: 28, padding: 2, border: '1px solid var(--line)', borderRadius: 3 }}
              />
            ) : null}
          </div>
          <div className="panel-note">
            画布上限 512 × 512 格。像素画常见尺寸是 32、48、64；AI 出图一般是 48 格配 16 倍放大。
          </div>
        </div>
      </div>
    </Modal>
  )
}
