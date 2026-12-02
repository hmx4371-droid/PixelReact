import type { PixelDoc } from './doc'

interface Patch {
  idx: Uint32Array
  before: Uint32Array
  after: Uint32Array
  label: string
  bytes: number
}

const BYTE_BUDGET = 64 * 1024 * 1024

export class History {
  private undoStack: Patch[] = []
  private redoStack: Patch[] = []
  private pending: Uint32Array | null = null
  private pendingLabel = ''
  private bytes = 0

  get canUndo() {
    return this.undoStack.length > 0
  }

  get canRedo() {
    return this.redoStack.length > 0
  }

  get undoCount() {
    return this.undoStack.length
  }

  get redoCount() {
    return this.redoStack.length
  }

  clear() {
    this.undoStack = []
    this.redoStack = []
    this.pending = null
    this.bytes = 0
  }

  begin(doc: PixelDoc, label = '绘制') {
    this.pending = doc.data.slice()
    this.pendingLabel = label
  }

  /** 返回是否产生了实际变更 */
  commit(doc: PixelDoc): boolean {
    const before = this.pending
    this.pending = null
    if (!before) return false

    let changed = 0
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== doc.data[i]) changed++
    }
    if (changed === 0) return false

    const idx = new Uint32Array(changed)
    const b = new Uint32Array(changed)
    const a = new Uint32Array(changed)
    let k = 0
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== doc.data[i]) {
        idx[k] = i
        b[k] = before[i]
        a[k] = doc.data[i]
        k++
      }
    }

    const patch: Patch = {
      idx,
      before: b,
      after: a,
      label: this.pendingLabel,
      bytes: idx.byteLength * 3,
    }
    this.undoStack.push(patch)
    this.bytes += patch.bytes
    while (this.bytes > BYTE_BUDGET && this.undoStack.length > 1) {
      const dropped = this.undoStack.shift()!
      this.bytes -= dropped.bytes
    }
    this.redoStack = []
    return true
  }

  /** 丢弃未提交的临时快照 */
  cancel() {
    this.pending = null
  }

  undo(doc: PixelDoc): boolean {
    const patch = this.undoStack.pop()
    if (!patch) return false
    for (let i = 0; i < patch.idx.length; i++) {
      doc.data[patch.idx[i]] = patch.before[i]
    }
    this.redoStack.push(patch)
    this.bytes -= patch.bytes
    return true
  }

  redo(doc: PixelDoc): boolean {
    const patch = this.redoStack.pop()
    if (!patch) return false
    for (let i = 0; i < patch.idx.length; i++) {
      doc.data[patch.idx[i]] = patch.after[i]
    }
    this.undoStack.push(patch)
    this.bytes += patch.bytes
    return true
  }
}
