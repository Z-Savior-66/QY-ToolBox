import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  disposeInpaintWorker,
  InpaintCancelledError,
  startInpaint,
} from '@/utils/inpaintClient'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  terminated = false
  posted: unknown[] = []

  constructor(
    public url: URL,
    public options?: WorkerOptions,
  ) {
    FakeWorker.instances.push(this)
  }

  postMessage(message: unknown, _transfer?: Transferable[]) {
    this.posted.push(message)
  }

  terminate() {
    this.terminated = true
  }
}

function jobArgs() {
  return [new Uint8ClampedArray(4), 1, 1, new Uint8Array([0]), 2] as const
}

describe('inpaintClient Worker 生命周期', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    vi.stubGlobal('Worker', FakeWorker)
  })

  afterEach(() => {
    disposeInpaintWorker()
    vi.unstubAllGlobals()
  })

  it('新任务开始前串行取消旧任务并终止旧 Worker', async () => {
    const first = startInpaint(...jobArgs())
    const firstWorker = FakeWorker.instances[0]
    expect(firstWorker).toBeDefined()

    const second = startInpaint(...jobArgs())
    await expect(first.promise).rejects.toBeInstanceOf(InpaintCancelledError)
    expect(firstWorker.terminated).toBe(true)
    expect(FakeWorker.instances).toHaveLength(2)
    expect(FakeWorker.instances[1].terminated).toBe(false)

    second.cancel()
    await expect(second.promise).rejects.toBeInstanceOf(InpaintCancelledError)
    expect(FakeWorker.instances[1].terminated).toBe(true)
  })

  it('disposeInpaintWorker 终止 Worker 并拒绝未完成任务', async () => {
    const job = startInpaint(...jobArgs())
    const worker = FakeWorker.instances[0]
    disposeInpaintWorker()
    await expect(job.promise).rejects.toBeInstanceOf(InpaintCancelledError)
    expect(worker.terminated).toBe(true)

    // 释放后再次启动会创建新的 Worker
    const next = startInpaint(...jobArgs())
    expect(FakeWorker.instances).toHaveLength(2)
    next.cancel()
    await expect(next.promise).rejects.toBeInstanceOf(InpaintCancelledError)
  })

  it('取消已完成的任务不会影响后续任务', async () => {
    const job = startInpaint(...jobArgs())
    const worker = FakeWorker.instances[0]
    const message = worker.posted[0] as { id: number }
    worker.onmessage?.({
      data: { type: 'done', id: message.id, width: 1, height: 1, pixels: new Uint8ClampedArray(4) },
    } as MessageEvent)
    await expect(job.promise).resolves.toEqual(new Uint8ClampedArray(4))
    job.cancel()
    expect(worker.terminated).toBe(false)
  })
})
