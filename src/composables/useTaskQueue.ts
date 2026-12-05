import { ref, computed, reactive, watch } from 'vue'
import type { ImageTask, ProcessSettings, QueueStats } from '@/types'
import { convertHeicToJpeg, decodeImage, processImage, ProcessCancelledError } from '@/utils/image'
import {
  genId,
  getBaseName,
  getFileExt,
  isSupportedImage,
  resolveOutputFormat,
} from '@/utils/format'

const SETTINGS_KEY = 'qingyan-toolbox:settings'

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
    icoFull: true,
    icoSizes: [],
  }
}

/** 从 localStorage 读取上次配置（逐项校验后与默认值合并） */
function loadSavedSettings(): ProcessSettings {
  const defaults = createDefaultSettings()
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return defaults
    const saved = JSON.parse(raw) as Partial<ProcessSettings>
    const merged = { ...defaults }
    if (
      saved.format &&
      [
        'original',
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/avif',
        'image/bmp',
        'image/gif',
        'image/tiff',
        'image/x-icon',
      ].includes(saved.format)
    ) {
      merged.format = saved.format
    }
    if (typeof saved.quality === 'number') {
      merged.quality = Math.min(1, Math.max(0.01, saved.quality))
    }
    if (
      typeof saved.rotate === 'number' &&
      Number.isFinite(saved.rotate) &&
      saved.rotate >= -180 &&
      saved.rotate <= 180
    ) {
      merged.rotate = Math.round(saved.rotate)
    }
    if (
      saved.resizeMode &&
      ['original', 'percent', 'width', 'height', 'dimensions', 'maxSide'].includes(saved.resizeMode)
    ) {
      merged.resizeMode = saved.resizeMode
    }
    if (typeof saved.percent === 'number') {
      merged.percent = Math.min(100, Math.max(1, saved.percent))
    }
    if (typeof saved.width === 'number') merged.width = Math.max(1, saved.width)
    if (typeof saved.height === 'number') merged.height = Math.max(1, saved.height)
    if (typeof saved.maxSide === 'number') merged.maxSide = Math.max(1, saved.maxSide)
    if (typeof saved.lockAspect === 'boolean') merged.lockAspect = saved.lockAspect
    if (typeof saved.icoFull === 'boolean') merged.icoFull = saved.icoFull
    if (Array.isArray(saved.icoSizes)) {
      const valid = saved.icoSizes.filter(
        (s): s is number => typeof s === 'number' && [16, 32, 48, 64, 128, 256].includes(s),
      )
      merged.icoSizes = [...new Set(valid)].sort((a, b) => a - b)
    }
    // 全尺寸与单尺寸都未选时回退为全尺寸
    if (!merged.icoFull && merged.icoSizes.length === 0) merged.icoFull = true
    return merged
  } catch {
    return defaults
  }
}

export function useTaskQueue() {
  const tasks = ref<ImageTask[]>([])
  const settings = reactive<ProcessSettings>(loadSavedSettings())
  /** 是否正在跑队列（用于禁用按钮） */
  const isRunning = ref(false)
  /** 用户请求取消当前队列 */
  const cancelRequested = ref(false)
  /** HEIC 转换中的任务 → 转换 Promise（处理前需等待） */
  const conversions = new Map<string, Promise<void>>()

  // 记忆用户配置
  watch(
    settings,
    () => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
      } catch {
        // 存储不可用（隐私模式/配额满）时静默忽略
      }
    },
    { deep: true },
  )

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
    for (const file of Array.from(files)) {
      if (!isSupportedImage(file)) {
        skipped.push(file.name)
        continue
      }
      const ext = getFileExt(file.name)
      const isHeic = ext === 'heic' || ext === 'heif' || /heic|heif/i.test(file.type)
      const id = genId()
      const sourceUrl = URL.createObjectURL(file)
      const task: ImageTask = {
        id,
        file,
        baseName: getBaseName(file.name),
        ext,
        sourceUrl,
        sourceWidth: 0,
        sourceHeight: 0,
        status: 'pending',
        resultBlob: null,
        resultUrl: null,
        resultWidth: 0,
        resultHeight: 0,
        error: null,
        progress: 0,
        stage: '',
        isHeic,
        converting: isHeic,
        createdAt: Date.now(),
      }
      tasks.value.push(task)

      if (isHeic) {
        // 浏览器无法直接解码 HEIC，先转为 JPEG 再进入队列
        const promise = convertHeicToJpeg(file)
          .then((blob) => {
            const newUrl = URL.createObjectURL(blob)
            URL.revokeObjectURL(task.sourceUrl)
            task.sourceUrl = newUrl
            return decodeImage(newUrl)
          })
          .then((img) => {
            task.sourceWidth = img.naturalWidth
            task.sourceHeight = img.naturalHeight
          })
          .catch(() => {
            task.status = 'error'
            task.error = 'task.errorHeic'
          })
          .finally(() => {
            task.converting = false
          })
        conversions.set(id, promise)
      } else {
        decodeImage(sourceUrl)
          .then((img) => {
            task.sourceWidth = img.naturalWidth
            task.sourceHeight = img.naturalHeight
          })
          .catch(() => {
            task.status = 'error'
            task.error = 'task.errorDecode'
          })
      }
    }
    return skipped
  }

  /** 从队列移除任务并释放资源 */
  function removeTask(id: string) {
    const idx = tasks.value.findIndex((t) => t.id === id)
    if (idx === -1) return
    const t = tasks.value[idx]
    conversions.delete(id)
    URL.revokeObjectURL(t.sourceUrl)
    if (t.resultUrl) URL.revokeObjectURL(t.resultUrl)
    tasks.value.splice(idx, 1)
  }

  /** 清空队列 */
  function clearAll() {
    if (isRunning.value) return
    conversions.clear()
    for (const t of tasks.value) {
      URL.revokeObjectURL(t.sourceUrl)
      if (t.resultUrl) URL.revokeObjectURL(t.resultUrl)
    }
    tasks.value = []
  }

  /** 请求取消当前队列处理（在当前任务的阶段边界生效） */
  function cancelProcessing() {
    if (isRunning.value) cancelRequested.value = true
  }

  /** 处理单个任务 */
  async function processOne(task: ImageTask): Promise<void> {
    // HEIC 还在转换时先等待转换完成
    const conversion = conversions.get(task.id)
    if (conversion) await conversion
    // 转换失败（没有可用源图）的任务不处理
    if (task.isHeic && task.sourceWidth === 0) return

    // 释放旧结果
    if (task.resultUrl) {
      URL.revokeObjectURL(task.resultUrl)
      task.resultUrl = null
    }
    task.resultBlob = null
    task.error = null
    task.status = 'processing'
    task.progress = 0
    task.stage = 'stage.decoding'
    try {
      const img = await decodeImage(task.sourceUrl)
      if (task.sourceWidth === 0) {
        task.sourceWidth = img.naturalWidth
        task.sourceHeight = img.naturalHeight
      }
      // 保持原格式时按源图类型解析（HEIC 已转为 JPEG）
      const outFormat = resolveOutputFormat(
        settings.format,
        task.isHeic ? 'image/jpeg' : task.file.type || `image/${task.ext}`,
      )
      const { blob, width, height } = await processImage(
        img,
        { ...settings, format: outFormat },
        {
          onProgress: (percent, stage) => {
            task.progress = percent
            task.stage = stage
          },
          shouldCancel: () => cancelRequested.value,
        },
      )
      // 取消请求可能落在最后的长阶段（如缩放）期间，完成前再检查一次
      if (cancelRequested.value) throw new ProcessCancelledError()
      task.resultBlob = blob
      task.resultUrl = URL.createObjectURL(blob)
      task.resultWidth = width
      task.resultHeight = height
      task.status = 'done'
      task.progress = 100
      task.stage = ''
    } catch (err) {
      if (err instanceof ProcessCancelledError) {
        task.status = 'pending'
        task.progress = 0
        task.stage = ''
        throw err
      }
      task.status = 'error'
      task.error = err instanceof Error ? err.message : 'task.errorProcess'
      task.progress = 0
      task.stage = ''
    }
  }

  /** 串行处理所有非完成状态的任务（pending + error 允许重试） */
  async function processAll(): Promise<void> {
    if (isRunning.value) return
    isRunning.value = true
    cancelRequested.value = false
    try {
      for (const task of tasks.value) {
        if (cancelRequested.value) break
        if (task.status === 'done') continue
        // 解码/转换失败的任务不自动重试
        if (task.status === 'error' && task.sourceWidth === 0) continue
        try {
          await processOne(task)
        } catch (err) {
          if (err instanceof ProcessCancelledError) break
        }
      }
    } finally {
      isRunning.value = false
      cancelRequested.value = false
    }
  }

  /** 重新处理全部任务（含已完成的，用于参数变更后） */
  async function reprocessAll(): Promise<void> {
    if (isRunning.value) return
    isRunning.value = true
    cancelRequested.value = false
    try {
      for (const task of tasks.value) {
        if (cancelRequested.value) break
        if (task.status === 'error' && task.sourceWidth === 0) continue
        try {
          await processOne(task)
        } catch (err) {
          if (err instanceof ProcessCancelledError) break
        }
      }
    } finally {
      isRunning.value = false
      cancelRequested.value = false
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
    cancelRequested,
    addFiles,
    removeTask,
    clearAll,
    cancelProcessing,
    processAll,
    reprocessAll,
    processTask,
  }
}
