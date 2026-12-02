import { useEditor, type ToolId } from '../state/editorStore'
import { Icon, type IconName } from './Icon'

const TOOLS: { id: ToolId; icon: IconName; label: string; key: string }[] = [
  { id: 'pencil', icon: 'pencil', label: '铅笔', key: 'B' },
  { id: 'eraser', icon: 'eraser', label: '橡皮', key: 'E' },
  { id: 'bucket', icon: 'bucket', label: '油漆桶', key: 'G' },
  { id: 'line', icon: 'line', label: '直线', key: 'L' },
  { id: 'rect', icon: 'rect', label: '矩形', key: 'R' },
  { id: 'ellipse', icon: 'circle', label: '圆形', key: 'C' },
  { id: 'select', icon: 'select', label: '选区', key: 'M' },
  { id: 'eyedropper', icon: 'eyedropper', label: '取色器', key: 'I' },
]

export function ToolRail() {
  const tool = useEditor((s) => s.tool)
  const setTool = useEditor((s) => s.setTool)
  const showGrid = useEditor((s) => s.showGrid)
  const toggleGrid = useEditor((s) => s.toggleGrid)
  const refCanvas = useEditor((s) => s.refCanvas)
  const showRef = useEditor((s) => s.showRef)
  const toggleRef = useEditor((s) => s.toggleRef)
  const setModal = useEditor((s) => s.setModal)

  return (
    <div className="toolrail">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          className="tool-btn"
          data-active={tool === t.id}
          title={`${t.label} (${t.key})`}
          aria-label={t.label}
          onClick={() => setTool(t.id)}
        >
          <Icon name={t.icon} />
        </button>
      ))}
      <div className="tool-sep" />
      <button
        className="tool-btn"
        data-active={showGrid}
        title="像素网格 (Ctrl+')"
        aria-label="像素网格"
        onClick={toggleGrid}
      >
        <Icon name="grid" />
      </button>
      <button
        className="tool-btn"
        data-active={showRef && !!refCanvas}
        title="参考层"
        aria-label="参考层"
        disabled={!refCanvas}
        style={!refCanvas ? { opacity: 0.35, cursor: 'default' } : undefined}
        onClick={toggleRef}
      >
        <Icon name="image" />
      </button>
      <div style={{ flex: 1 }} />
      <button
        className="tool-btn"
        title="快捷键与说明 (?)"
        aria-label="快捷键与说明"
        onClick={() => setModal('shortcuts')}
      >
        <Icon name="help" />
      </button>
    </div>
  )
}
