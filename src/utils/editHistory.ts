/** 带容量上限的撤销 / 重做快照栈；超出条目数或字节预算时丢弃最旧记录 */

/** 恢复快照后画布像素是否变化；带 base 的快照需要重新编码导出结果 */
export function snapshotChangedPixels(snapshot: { base: unknown | null }): boolean {
  return snapshot.base != null
}

export interface SnapshotHistoryOptions<T> {
  maxEntries?: number
  maxBytes?: number
  sizeOf?: (value: T) => number
}

interface Entry<T> {
  value: T
  bytes: number
}

export class SnapshotHistory<T> {
  private readonly maxEntries: number
  private readonly maxBytes: number
  private readonly sizeOf: (value: T) => number
  private undoStack: Entry<T>[] = []
  private redoStack: Entry<T>[] = []
  private undoBytes = 0
  private redoBytes = 0

  constructor(options: SnapshotHistoryOptions<T> = {}) {
    this.maxEntries = Math.max(1, options.maxEntries ?? 40)
    this.maxBytes = Math.max(0, options.maxBytes ?? Number.POSITIVE_INFINITY)
    this.sizeOf = options.sizeOf ?? (() => 1)
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  get undoSize(): number {
    return this.undoStack.length
  }

  get redoSize(): number {
    return this.redoStack.length
  }

  /** 记录一次新操作前的状态，清空重做栈并按预算裁剪最旧记录 */
  push(value: T): void {
    const entry: Entry<T> = { value, bytes: Math.max(0, this.sizeOf(value)) }
    this.undoStack.push(entry)
    this.undoBytes += entry.bytes
    this.redoStack = []
    this.redoBytes = 0
    this.trimUndo()
  }

  /** 查看最近一条可撤销状态 */
  peekUndo(): T | null {
    return this.undoStack.length ? this.undoStack[this.undoStack.length - 1].value : null
  }

  /** 查看最近一条可重做状态 */
  peekRedo(): T | null {
    return this.redoStack.length ? this.redoStack[this.redoStack.length - 1].value : null
  }

  /** 撤销：弹出最近状态，把当前状态压入重做栈 */
  undo(current: T): T | null {
    const entry = this.undoStack.pop()
    if (!entry) return null
    this.undoBytes -= entry.bytes
    const next: Entry<T> = { value: current, bytes: Math.max(0, this.sizeOf(current)) }
    this.redoStack.push(next)
    this.redoBytes += next.bytes
    this.trimRedo()
    return entry.value
  }

  /** 重做：弹出最近撤销的状态，把当前状态压回撤销栈 */
  redo(current: T): T | null {
    const entry = this.redoStack.pop()
    if (!entry) return null
    this.redoBytes -= entry.bytes
    const next: Entry<T> = { value: current, bytes: Math.max(0, this.sizeOf(current)) }
    this.undoStack.push(next)
    this.undoBytes += next.bytes
    this.trimUndo()
    return entry.value
  }

  /** 限制撤销栈预算；至少保留一条最新快照作为兜底 */
  private trimUndo(): void {
    while (
      this.undoStack.length > this.maxEntries ||
      (this.undoBytes > this.maxBytes && this.undoStack.length > 1)
    ) {
      const removed = this.undoStack.shift()
      if (!removed) break
      this.undoBytes -= removed.bytes
    }
  }

  /** 限制重做栈预算；至少保留一条最新快照作为兜底 */
  trimRedo(): void {
    while (
      this.redoStack.length > this.maxEntries ||
      (this.redoBytes > this.maxBytes && this.redoStack.length > 1)
    ) {
      const removed = this.redoStack.shift()
      if (!removed) break
      this.redoBytes -= removed.bytes
    }
  }

  clear(): void {
    this.undoStack = []
    this.redoStack = []
    this.undoBytes = 0
    this.redoBytes = 0
  }
}
