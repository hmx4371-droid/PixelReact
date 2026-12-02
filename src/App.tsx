import { useEffect, useMemo, useRef, useState } from 'react'
import { get, set } from 'idb-keyval'
import { CanvasStage } from './render/CanvasStage'
import { ImportDialog } from './import/ImportDialog'
import { ExportDialog } from './export/ExportDialog'
import { parseProject, serializeProject } from './export/project'
import { downloadBlob, sanitizeName } from './export/raster'
import { history, useEditor } from './state/editorStore'
import { SidePanel } from './ui/SidePanel'
import { StatusBar } from './ui/StatusBar'
import { ToolRail } from './ui/ToolRail'
import { TopBar } from './ui/TopBar'
import { NewDocDialog } from './ui/NewDocDialog'
import { ShortcutsDialog } from './ui/ShortcutsDialog'
import { Button } from './ui/controls'

const DRAFT_KEY = 'pixelmend:draft.v1'

interface Clip {
  data: Uint32Array
  w: number
  h: number
}

export default function App() {
  const doc = useEditor((s) => s.doc)
  const rev = useEditor((s) => s.rev)
  const dirty = useEditor((s) => s.dirty)
  const refCanvas = useEditor((s) => s.refCanvas)
  const modal = useEditor((s) => s.modal)
  const setModal = useEditor((s) => s.setModal)
  const toast = useEditor((s) => s.toast)
  const toastId = useEditor((s) => s.toastId)

  const [importFile, setImportFile] = useState<File | null>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  const clipRef = useRef<Clip | null>(null)

  const isBlank = useMemo(() => {
    for (let i = 0; i < doc.data.length; i++) if (doc.data[i] !== 0) return false
    return true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, rev])

  // 恢复草稿
  useEffect(() => {
    let cancelled = false
    get(DRAFT_KEY)
      .then((text) => {
        if (cancelled || typeof text !== 'string') return
        const { doc: restored, reference } = parseProject(text)
        useEditor.getState().replaceDoc(restored, reference)
        useEditor.getState().markSaved()
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // 自动保存
  useEffect(() => {
    if (!dirty) return
    const timer = setTimeout(() => {
      try {
        const text = serializeProject(doc, refCanvas)
        void set(DRAFT_KEY, text).then(() => useEditor.getState().markSaved())
      } catch {
        /* 忽略存储失败 */
      }
    }, 800)
    return () => clearTimeout(timer)
  }, [rev, dirty, doc, refCanvas])

  // toast 自动消失
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => useEditor.setState({ toast: null }), 1800)
    return () => clearTimeout(timer)
  }, [toast, toastId])

  const openProject = async (file: File) => {
    try {
      const text = await file.text()
      const { doc: next, reference } = parseProject(text)
      useEditor.getState().replaceDoc(next, reference)
      useEditor.getState().toastMsg('工程已打开')
    } catch (err) {
      console.error(err)
      useEditor.getState().toastMsg('工程文件无法读取')
    }
  }

  const saveProject = () => {
    const st = useEditor.getState()
    const text = serializeProject(st.doc, st.refCanvas)
    downloadBlob(
      new Blob([text], { type: 'application/json' }),
      `${sanitizeName(st.doc.meta.name)}.pxproj.json`,
    )
    st.toastMsg('工程已保存')
  }

  // 快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const st = useEditor.getState()
      if (st.modal) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        st.redo()
        return
      }
      if (mod && key === 'a') {
        e.preventDefault()
        st.setSelection({ x: 0, y: 0, w: st.doc.width, h: st.doc.height })
        return
      }
      if (mod && key === 'c') {
        const sel = st.selection ?? { x: 0, y: 0, w: st.doc.width, h: st.doc.height }
        const data = new Uint32Array(sel.w * sel.h)
        for (let y = 0; y < sel.h; y++) {
          for (let x = 0; x < sel.w; x++) {
            const sx = sel.x + x
            const sy = sel.y + y
            if (sx >= 0 && sy >= 0 && sx < st.doc.width && sy < st.doc.height) {
              data[y * sel.w + x] = st.doc.data[sy * st.doc.width + sx]
            }
          }
        }
        clipRef.current = { data, w: sel.w, h: sel.h }
        st.toastMsg('已复制')
        return
      }
      if (mod && key === 'x') {
        const sel = st.selection
        if (!sel) return
        const data = new Uint32Array(sel.w * sel.h)
        history.begin(st.doc, '剪切')
        for (let y = 0; y < sel.h; y++) {
          for (let x = 0; x < sel.w; x++) {
            const i = (sel.y + y) * st.doc.width + (sel.x + x)
            if (i >= 0 && i < st.doc.data.length) {
              data[y * sel.w + x] = st.doc.data[i]
              st.doc.data[i] = 0
            }
          }
        }
        clipRef.current = { data, w: sel.w, h: sel.h }
        if (history.commit(st.doc)) st.syncHistory()
        st.bump()
        st.toastMsg('已剪切')
        return
      }
      if (mod && key === 'v') {
        const clip = clipRef.current
        if (!clip) return
        const ox = st.selection?.x ?? 0
        const oy = st.selection?.y ?? 0
        history.begin(st.doc, '粘贴')
        for (let y = 0; y < clip.h; y++) {
          for (let x = 0; x < clip.w; x++) {
            const v = clip.data[y * clip.w + x]
            if (v === 0) continue
            const tx = ox + x
            const ty = oy + y
            if (tx < 0 || ty < 0 || tx >= st.doc.width || ty >= st.doc.height) continue
            st.doc.data[ty * st.doc.width + tx] = v
          }
        }
        if (history.commit(st.doc)) st.syncHistory()
        st.bump()
        st.setSelection({ x: ox, y: oy, w: clip.w, h: clip.h })
        st.toastMsg('已粘贴')
        return
      }
      if (mod && key === 's') {
        e.preventDefault()
        saveProject()
        return
      }
      if (mod && key === 'o') {
        e.preventDefault()
        projectInputRef.current?.click()
        return
      }
      if (mod && key === 'n') {
        e.preventDefault()
        st.setModal('new')
        return
      }
      if (key === 'delete' || key === 'backspace') {
        e.preventDefault()
        const sel = st.selection
        if (!sel) return
        history.begin(st.doc, '清除选区')
        for (let y = 0; y < sel.h; y++) {
          for (let x = 0; x < sel.w; x++) {
            const tx = sel.x + x
            const ty = sel.y + y
            if (tx < 0 || ty < 0 || tx >= st.doc.width || ty >= st.doc.height) continue
            st.doc.data[ty * st.doc.width + tx] = 0
          }
        }
        if (history.commit(st.doc)) st.syncHistory()
        st.bump()
        return
      }
      if (key === 'escape') {
        st.setSelection(null)
        return
      }
      if (key === '?') {
        st.setModal('shortcuts')
        return
      }
      if (key === 'b') st.setTool('pencil')
      if (key === 'e') st.setTool('eraser')
      if (key === 'g') st.setTool('bucket')
      if (key === 'l') st.setTool('line')
      if (key === 'r') st.setTool('rect')
      if (key === 'm') st.setTool('select')
      if (key === 'i') st.setTool('eyedropper')
      if (key === '[') st.setBrushSize(Math.max(1, st.brushSize - 1))
      if (key === ']') st.setBrushSize(Math.min(8, st.brushSize + 1))
      if (key === '1') st.requestZoom('fit')
      if (key === '2') st.requestZoom('actual')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const closeImport = () => {
    setModal(null)
    setImportFile(null)
  }

  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDrop={(e) => {
        e.preventDefault()
        const file = e.dataTransfer.files?.[0]
        if (!file) return
        if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name) || file.type.startsWith('image/')) {
          setImportFile(file)
          setModal('import')
        } else if (/\.json$/i.test(file.name)) {
          void openProject(file)
        }
      }}
    >
      <TopBar
        onNew={() => setModal('new')}
        onImport={() => imageInputRef.current?.click()}
        onOpen={() => projectInputRef.current?.click()}
        onExport={() => setModal('export')}
      />

      <div className="workbench">
        <ToolRail />
        <CanvasStage>
          {isBlank && !refCanvas ? (
            <div className="start-hint" onPointerDown={(e) => e.stopPropagation()}>
              <span>拖入 AI 生成的像素图，自动识别网格与配色</span>
              <Button size="sm" variant="outline" onClick={() => imageInputRef.current?.click()}>
                选择图片
              </Button>
              <Button size="sm" variant="outline" onClick={() => setModal('new')}>
                新建画布
              </Button>
            </div>
          ) : null}
        </CanvasStage>
        <SidePanel />
      </div>

      <StatusBar />

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) {
            setImportFile(f)
            setModal('import')
          }
          e.target.value = ''
        }}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void openProject(f)
          e.target.value = ''
        }}
      />

      {modal === 'import' && importFile ? (
        <ImportDialog file={importFile} onClose={closeImport} />
      ) : null}
      {modal === 'new' ? <NewDocDialog onClose={() => setModal(null)} /> : null}
      {modal === 'export' ? <ExportDialog onClose={() => setModal(null)} /> : null}
      {modal === 'shortcuts' ? <ShortcutsDialog onClose={() => setModal(null)} /> : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  )
}
