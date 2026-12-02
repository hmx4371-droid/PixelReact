import { useEditor } from '../state/editorStore'

const LABELS: Record<string, string> = {
  pencil: '铅笔',
  eraser: '橡皮',
  bucket: '油漆桶',
  line: '直线',
  rect: '矩形',
  ellipse: '圆形',
  select: '选区',
  eyedropper: '取色器',
}

export function StatusBar() {
  const tool = useEditor((s) => s.tool)
  const cursor = useEditor((s) => s.cursor)
  const doc = useEditor((s) => s.doc)
  const zoom = useEditor((s) => s.zoom)
  const selection = useEditor((s) => s.selection)
  const dirty = useEditor((s) => s.dirty)
  const savedAt = useEditor((s) => s.savedAt)
  const refCanvas = useEditor((s) => s.refCanvas)

  const time = savedAt
    ? new Date(savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <footer className="statusbar">
      <span className="plain" style={{ color: 'var(--ink-2)' }}>
        {doc.meta.name || '未命名'}
      </span>
      <span className="plain">{LABELS[tool] ?? tool}</span>
      <span className="dot" data-dirty={dirty || undefined} />
      <span className="plain">{dirty ? '未保存' : time ? `已保存 ${time}` : '就绪'}</span>
      <span className="spacer" />
      {selection ? (
        <span>
          选区 {selection.w}×{selection.h}
        </span>
      ) : null}
      <span>{cursor ? `${cursor.x}, ${cursor.y}` : '—'}</span>
      <span>
        {doc.width}×{doc.height}
      </span>
      <span>{Math.round(zoom * 100)}%</span>
      {refCanvas ? <span className="plain">按住 \ 对比原图</span> : null}
    </footer>
  )
}
