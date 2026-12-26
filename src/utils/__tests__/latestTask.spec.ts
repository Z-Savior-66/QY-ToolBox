import { describe, expect, it } from 'vitest'
import { LatestTask } from '@/utils/latestTask'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('LatestTask', () => {
  it('等待期间出现新任务时继续等待最新一次', async () => {
    const task = new LatestTask()
    const first = deferred()
    const second = deferred()
    task.track(first.promise)
    const waiting = task.wait()

    let settled = false
    void waiting.then(() => {
      settled = true
    })

    first.resolve()
    await Promise.resolve()
    expect(settled).toBe(false)

    task.track(second.promise)
    second.resolve()
    await waiting
    expect(settled).toBe(true)
    expect(task.pending).toBe(false)
  })

  it('没有任务时立即完成', async () => {
    const task = new LatestTask()
    await expect(task.wait()).resolves.toBeUndefined()
  })

  it('旧任务结束后不影响新任务状态', async () => {
    const task = new LatestTask()
    const first = deferred()
    const second = deferred()
    task.track(first.promise)
    task.track(second.promise)
    first.resolve()
    await Promise.resolve()
    expect(task.pending).toBe(true)
    second.resolve()
    await task.wait()
    expect(task.pending).toBe(false)
  })
})
