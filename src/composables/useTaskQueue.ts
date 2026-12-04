import { ref, computed, reactive } from 'vue'
import type { ImageTask, ProcessSettings, QueueStats } from '@/types'
import { decodeImage, processImage } from '@/utils/image'
import { genId, getBaseName, getFileExt, isSupportedImage } from '@/utils/format'

/** 默认处理参数 */
export function createDefaultSettings(): ProcessSettings {
  return {
    format: 'image/jpeg',
    quality: 0.85,
    rotate: 0,
    resizeMode: 'original',
    percent: 80,
    width: 1920,
    height: 1080,
    maxSide: 1920,
    lockAspect: true,
    stripExif: true,
  }
}

export function useTaskQueue() {
  const tasks = ref<ImageTask[]>([])
  const settings = reactive<ProcessSettings>(createDefaultSettings())
  /** 是否正在跑队列（用于禁用按钮） */
  const isRunning = ref(false)

  const stats = computed<QueueStats>(() => {
    const list = tasks.value
    const s: QueueStats = {
      total: list.length,
      pending: 0,
      processing: 0,
      done: 0,
      error: 0,
      sourceBytes: 0,
      resultBytes: 0,
    }
    for (const t of list) {
      s[t.status]++
      if (t.status === 'done') {
        s.sourceBytes += t.file.size
        s.resultBytes += t.resultBlob?.size ?? 0
      }
    }
    return s
  })

  /** 添加文件到队列，返回被跳过的文件名（不支持的格式） */
  async function addFiles(files: FileList | File[]): Promise<string[]> {
    const skipped: string[] = []
    const list = Array.from(files)
    for (const file of list) {
      if (!isSupportedImage(file)) {
        skipped.push(file.name)
        continue
      }
      const id = genId()
      const sourceUrl = URL.createObjectURL(file)
      // 先创建一个占位任务（解码尺寸时显示 pending）
      const task: ImageTask = {
        id,
        file,
        baseName: getBaseName(file.name),
        ext: getFileExt(file.name),
        sourceUrl,
        sourceWidth: 0,
        sourceHeight: 0,
        status: 'pending',
        resultBlob: null,
        resultUrl: null,
        resultWidth: 0,
        resultHeight: 0,
        error: null,
        createdAt: Date.now(),
      }
      tasks.value.push(task)
      // 异步解码获取原图尺寸（失败则标记为 error）
      decodeImage(sourceUrl)
        .then((img) => {
          task.sourceWidth = img.naturalWidth
          task.sourceHeight = img.naturalHeight
        })
        .catch(() => {
          task.status = 'error'
          task.error = '图片解码失败，可能文件已损坏'
        })
    }
    return skipped
  }

  /** 从队列移除任务并释放资源 */
  function removeTask(id: string) {
    const idx = tasks.value.findIndex((t) => t.id === id)
    if (idx === -1) return
    const t = tasks.value[idx]
    URL.revokeObjectURL(t.sourceUrl)
    if (t.resultUrl) URL.revokeObjectURL(t.resultUrl)
    tasks.value.splice(idx, 1)
  }

  /** 清空队列 */
  function clearAll() {
    if (isRunning.value) return
    for (const t of tasks.value) {
      URL.revokeObjectURL(t.sourceUrl)
      if (t.resultUrl) URL.revokeObjectURL(t.resultUrl)
    }
    tasks.value = []
  }

  /** 处理单个任务 */
  async function processOne(task: ImageTask): Promise<void> {
    // 释放旧结果
    if (task.resultUrl) {
      URL.revokeObjectURL(task.resultUrl)
      task.resultUrl = null
    }
    task.resultBlob = null
    task.error = null
    task.status = 'processing'
    try {
      const img = await decodeImage(task.sourceUrl)
      // 同时更新原图尺寸（首次添加时已解码，但这里再确认一次）
      if (task.sourceWidth === 0) {
        task.sourceWidth = img.naturalWidth
        task.sourceHeight = img.naturalHeight
      }
      const { blob, width, height } = await processImage(img, settings)
      task.resultBlob = blob
      task.resultUrl = URL.createObjectURL(blob)
      task.resultWidth = width
      task.resultHeight = height
      task.status = 'done'
    } catch (err) {
      task.status = 'error'
      task.error = err instanceof Error ? err.message : '处理失败'
    }
  }

  /** 串行处理所有非 processing 状态的任务（pending + error 允许重试） */
  async function processAll(): Promise<void> {
    if (isRunning.value) return
    isRunning.value = true
    try {
      for (const task of tasks.value) {
        // 跳过已完成（除非用户主动重试）
        if (task.status === 'done') continue
        await processOne(task)
      }
    } finally {
      isRunning.value = false
    }
  }

  /** 重新处理全部任务（含已完成的，用于参数变更后） */
  async function reprocessAll(): Promise<void> {
    if (isRunning.value) return
    isRunning.value = true
    try {
      for (const task of tasks.value) {
        await processOne(task)
      }
    } finally {
      isRunning.value = false
    }
  }

  /** 处理单个任务（供 UI 单独重试） */
  async function processTask(id: string): Promise<void> {
    const task = tasks.value.find((t) => t.id === id)
    if (!task || task.status === 'processing') return
    await processOne(task)
  }

  return {
    tasks,
    settings,
    stats,
    isRunning,
    addFiles,
    removeTask,
    clearAll,
    processAll,
    reprocessAll,
    processTask,
  }
}
