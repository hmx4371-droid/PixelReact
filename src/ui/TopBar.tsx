import { useEditor } from '../state/editorStore'
import { Button, IconButton } from './controls'

export function TopBar({
  onNew,
  onImport,
  onOpen,
  onExport,
}: {
  onNew: () => void
  onImport: () => void
  onOpen: () => void
  onExport: () => void
}) {
  const undoDepth = useEditor((s) => s.undoDepth)
  const redoDepth = useEditor((s) => s.redoDepth)
  const zoom = useEditor((s) => s.zoom)
  const requestZoom = useEditor((s) => s.requestZoom)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="brand-name">像素修补台</span>
      </div>

      <div className="topbar-group">
        <Button size="sm" icon="plus" onClick={onNew}>
          新建
        </Button>
        <Button size="sm" icon="import" onClick={onImport}>
          导入图片
        </Button>
        <Button size="sm" icon="folder" onClick={onOpen}>
          打开工程
        </Button>
      </div>

      <div className="topbar-spacer" />

      <div className="topbar-group">
        <IconButton
          icon="undo"
          label="撤销 (Ctrl+Z)"
          size="sm"
          disabled={undoDepth === 0}
          onClick={undo}
        />
        <IconButton
          icon="redo"
          label="重做 (Ctrl+Shift+Z)"
          size="sm"
          disabled={redoDepth === 0}
          onClick={redo}
        />
      </div>

      <div className="topbar-sep" />

      <div className="topbar-group">
        <IconButton icon="minus" label="缩小" size="sm" onClick={() => requestZoom('out')} />
        <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
        <IconButton icon="plus" label="放大" size="sm" onClick={() => requestZoom('in')} />
        <IconButton icon="fit" label="适应窗口 (1)" size="sm" onClick={() => requestZoom('fit')} />
      </div>

      <div className="topbar-sep" />

      <Button variant="primary" size="sm" icon="export" onClick={onExport}>
        导出
      </Button>
    </header>
  )
}
