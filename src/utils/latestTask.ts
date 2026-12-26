/**
 * 跟踪最近一次异步任务：新的任务会取代旧的，
 * 等待方始终等到最新一次结束，避免拿到被覆盖前的旧结果。
 */
export class LatestTask {
  private current: Promise<unknown> | null = null

  /** 记录并启动任务，返回原 Promise 便于调用方继续链式处理 */
  track<T>(task: Promise<T>): Promise<T> {
    const tracked = task.finally(() => {
      if (this.current === tracked) this.current = null
    })
    this.current = tracked
    return tracked
  }

  get pending(): boolean {
    return this.current !== null
  }

  /** 等待最近一次任务完成；等待期间若有新任务，会继续等待新任务 */
  async wait(): Promise<void> {
    let task = this.current
    while (task) {
      await task
      if (task === this.current) return
      task = this.current
    }
  }
}
