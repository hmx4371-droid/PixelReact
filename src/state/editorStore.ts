import { create } from 'zustand'
import { createDoc, cloneDoc, type PixelDoc } from '../core/doc'
import { History } from '../core/history'
import type { RGB } from '../core/color'

export type ToolId = 'pencil' | 'eraser' | 'bucket' | 'line' | 'rect' | 'ellipse' | 'select' | 'eyedropper'

export type ModalKind = 'import' | 'export' | 'new' | 'shortcuts' | null

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface ZoomRequest {
  type: 'in' | 'out' | 'fit' | 'actual' | 'set'
  value?: number
  nonce: number
}

interface EditorState {
  doc: PixelDoc
  rev: number
  tool: ToolId
  color: string
  brushSize: number
  showGrid: boolean
  showRef: boolean
  refOpacity: number
  symmetryX: boolean
  symmetryY: boolean
  selection: Rect | null
  cursor: { x: number; y: number } | null
  refCanvas: HTMLCanvasElement | null
  zoom: number
  zoomRequest: ZoomRequest
  fitNonce: number
  modal: ModalKind
  undoDepth: number
  redoDepth: number
  dirty: boolean
  savedAt: number | null
  toast: string | null
  toastId: number

  setTool: (t: ToolId) => void
  setColor: (hex: string) => void
  setBrushSize: (n: number) => void
  toggleGrid: () => void
  toggleRef: () => void
  setRefOpacity: (n: number) => void
  toggleSymmetry: (axis: 'x' | 'y') => void
  setSelection: (r: Rect | null) => void
  setCursor: (c: { x: number; y: number } | null) => void
  setRefCanvas: (c: HTMLCanvasElement | null) => void
  setZoom: (z: number) => void
  requestZoom: (type: ZoomRequest['type'], value?: number) => void
  setModal: (m: ModalKind) => void
  bump: () => void
  markSaved: () => void
  syncHistory: () => void
  undo: () => void
  redo: () => void
  replaceDoc: (doc: PixelDoc, ref?: HTMLCanvasElement | null) => void
  newDoc: (w: number, h: number, bg: RGB | null) => void
  setPalette: (colors: string[]) => void
  toastMsg: (msg: string) => void
  setDocSize: (w: number, h: number) => void
}

export const history = new History()

const initial = createDoc(32, 32, { name: '未命名', palette: ['#1b1b19', '#ffffff'] })

export const useEditor = create<EditorState>()((set, get) => ({
  doc: initial,
  rev: 0,
  tool: 'pencil',
  color: '#1b1b19',
  brushSize: 1,
  showGrid: true,
  showRef: true,
  refOpacity: 0.5,
  symmetryX: false,
  symmetryY: false,
  selection: null,
  cursor: null,
  refCanvas: null,
  zoom: 8,
  zoomRequest: { type: 'fit', nonce: 0 },
  fitNonce: 0,
  modal: null,
  undoDepth: 0,
  redoDepth: 0,
  dirty: false,
  savedAt: null,
  toast: null,
  toastId: 0,

  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setBrushSize: (brushSize) => set({ brushSize }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleRef: () => set((s) => ({ showRef: !s.showRef })),
  setRefOpacity: (refOpacity) => set({ refOpacity }),
  toggleSymmetry: (axis) =>
    set((s) => (axis === 'x' ? { symmetryX: !s.symmetryX } : { symmetryY: !s.symmetryY })),
  setSelection: (selection) => set({ selection }),
  setCursor: (cursor) => set({ cursor }),
  setRefCanvas: (refCanvas) => set({ refCanvas }),
  setZoom: (zoom) => set({ zoom }),
  requestZoom: (type, value) =>
    set((s) => ({ zoomRequest: { type, value, nonce: s.zoomRequest.nonce + 1 } })),
  setModal: (modal) => set({ modal }),
  bump: () => set((s) => ({ rev: s.rev + 1, dirty: true })),
  markSaved: () => set({ dirty: false, savedAt: Date.now() }),
  syncHistory: () =>
    set(() => ({ undoDepth: history.undoCount, redoDepth: history.redoCount })),
  undo: () => {
    const { doc } = get()
    if (history.undo(doc)) {
      set((s) => ({ rev: s.rev + 1, dirty: true }))
      get().syncHistory()
      get().toastMsg('已撤销')
    }
  },
  redo: () => {
    const { doc } = get()
    if (history.redo(doc)) {
      set((s) => ({ rev: s.rev + 1, dirty: true }))
      get().syncHistory()
      get().toastMsg('已重做')
    }
  },
  replaceDoc: (doc, ref) => {
    history.clear()
    set((s) => ({
      doc,
      refCanvas: ref === undefined ? null : ref,
      showRef: false,
      rev: s.rev + 1,
      selection: null,
      undoDepth: 0,
      redoDepth: 0,
      dirty: true,
      zoomRequest: { type: 'fit', nonce: s.zoomRequest.nonce + 1 },
    }))
  },
  newDoc: (w, h, bg) => {
    const bgHex = bg
      ? `#${bg.r.toString(16).padStart(2, '0')}${bg.g.toString(16).padStart(2, '0')}${bg.b
          .toString(16)
          .padStart(2, '0')}`
      : null
    const palette = bgHex ? [bgHex, '#1b1b19', '#ffffff'] : ['#1b1b19', '#ffffff']
    const doc = createDoc(w, h, { fill: bg, name: '未命名', palette })
    get().replaceDoc(doc, null)
  },
  setPalette: (colors) =>
    set((s) => {
      s.doc.palette = colors
      return { rev: s.rev + 1, dirty: true }
    }),
  toastMsg: (msg) => set((s) => ({ toast: msg, toastId: s.toastId + 1 })),
  setDocSize: (w, h) => {
    const { doc } = get()
    const next = createDoc(w, h, { palette: doc.palette, name: doc.meta.name })
    next.meta = { ...doc.meta }
    const copyW = Math.min(w, doc.width)
    const copyH = Math.min(h, doc.height)
    for (let y = 0; y < copyH; y++) {
      for (let x = 0; x < copyW; x++) {
        next.data[y * w + x] = doc.data[y * doc.width + x]
      }
    }
    get().replaceDoc(next, get().refCanvas)
  },
}))

/** 供工具层直接读取，避免在热路径里走 React */
export function currentDoc(): PixelDoc {
  return useEditor.getState().doc
}

export function bumpDoc() {
  useEditor.getState().bump()
}

/** 拖入/粘贴图片用的统一入口 */
export async function readImageFile(file: File | Blob): Promise<{ bitmap: ImageBitmap; img: ImageData }> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height, { colorSpace: 'srgb' })
  return { bitmap, img }
}

export { cloneDoc }
