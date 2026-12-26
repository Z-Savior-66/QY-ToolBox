import type { InpaintWorkerRequest, InpaintWorkerResponse } from '@/types/inpaint'

export class InpaintCancelledError extends Error {
  constructor() {
    super('已取消')
    this.name = 'InpaintCancelledError'
  }
}

export interface InpaintJob {
  promise: Promise<Uint8ClampedArray>
  /** 取消任务并终止当前 Worker，避免继续占用 CPU */
  cancel: () => void
}

interface PendingJob {
  resolve: (pixels: Uint8ClampedArray) => void
  reject: (error: Error) => void
  onProgress?: (progress: number) => void
}

let worker: Worker | null = null
let seq = 1
const pending = new Map<number, PendingJob>()

function rejectAll(error: Error) {
  for (const job of pending.values()) job.reject(error)
  pending.clear()
}

/** 拒绝所有未完成任务并终止 Worker，保证同一时刻只有一个任务占用 CPU */
function cancelPending(error: Error, cancelledId?: number) {
  for (const [key, job] of pending.entries()) {
    job.reject(key === cancelledId ? new InpaintCancelledError() : error)
  }
  pending.clear()
  if (worker) {
    worker.terminate()
    worker = null
  }
}

/** 释放 Worker 并拒绝未完成任务；组件卸载时调用 */
export function disposeInpaintWorker(): void {
  cancelPending(new InpaintCancelledError())
}

function getWorker(): Worker {
  if (worker) return worker
  const instance = new Worker(new URL('../workers/inpaint.worker.ts', import.meta.url), {
    type: 'module',
  })
  instance.onmessage = (event: MessageEvent<InpaintWorkerResponse>) => {
    const message = event.data
    const job = pending.get(message.id)
    if (!job) return
    if (message.type === 'progress') {
      job.onProgress?.(message.progress)
      return
    }
    pending.delete(message.id)
    if (message.type === 'error') {
      job.reject(new Error(message.message))
      return
    }
    job.resolve(message.pixels)
  }
  instance.onerror = (event) => {
    rejectAll(new Error(event.message || '图像修复运行失败'))
    instance.terminate()
    if (worker === instance) worker = null
  }
  worker = instance
  return instance
}

/** 在 Web Worker 中修复掩码区域，输入数组不会被修改 */
export function startInpaint(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  radius: number,
  onProgress?: (progress: number) => void,
): InpaintJob {
  // 新任务开始前串行取消旧任务，避免多个任务并发占用同一 Worker
  if (pending.size) cancelPending(new InpaintCancelledError())
  const id = seq++
  // 复制一份用于转移，避免把组件持有的像素与掩码置为 detached
  const sendPixels = new Uint8ClampedArray(pixels)
  const sendMask = new Uint8Array(mask)

  const promise = new Promise<Uint8ClampedArray>((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress })
    const payload: InpaintWorkerRequest = {
      type: 'run',
      id,
      width,
      height,
      radius,
      pixels: sendPixels,
      mask: sendMask,
    }
    try {
      getWorker().postMessage(payload, [
        sendPixels.buffer as ArrayBuffer,
        sendMask.buffer as ArrayBuffer,
      ])
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })

  const cancel = () => {
    if (!pending.has(id)) return
    cancelPending(new Error('任务已取消'), id)
  }

  return { promise, cancel }
}
