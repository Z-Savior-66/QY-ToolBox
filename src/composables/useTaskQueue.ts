import { ref, computed, reactive, watch } from 'vue'
import type {
  GridSlice,
  ImageTask,
  ProcessSettings,
  QueueStats,
  WatermarkPosition,
} from '@/types'
import {
  convertHeicToJpeg,
  decodeImage,
  processImage,
  ProcessCancelledError,
  DEFAULT_COLOR_ADJUSTMENTS,
  DEFAULT_RESTORE_SETTINGS,
} from '@/utils/image'
import {
  genId,
  getBaseName,
  getFileExt,
  isSupportedImage,
  resolveOutputFormat,
} from '@/utils/format'
import { ensureAiFaceReady, restoreFacesOnCanvas } from '@/utils/aiFaceRestore'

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
    watermark: {
      enabled: false,
      type: 'text',
      text: '清砚工具箱',
      sizePercent: 5,
      color: '#ffffff',
      opacity: 0.1,
      positions: [
        'top-left',
        'top-center-left',
        'top-center-right',
        'top-right',
        'middle-left',
        'middle-center-left',
        'middle-center-right',
        'middle-right',
        'bottom-left',
        'bottom-center-left',
        'bottom-center-right',
        'bottom-right',
      ],
      irregular: false,
      rotation: -45,
    },
    color: { ...DEFAULT_COLOR_ADJUSTMENTS },
    preset: {
      id: 'moments',
      width: 1080,
      height: 1080,
      fit: 'contain',
    },
    cutout: {
      color: '#ffffff',
      tolerance: 20,
      feather: 20,
    },
    restore: { ...DEFAULT_RESTORE_SETTINGS },
  }
}

/** 从 localStorage 读取上次配置（逐项校验后与默认值合并） */
function loadSavedSettings(settingsKey: string, defaults: ProcessSettings): ProcessSettings {
  try {
    const raw = localStorage.getItem(settingsKey)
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

    // 水印设置逐项校验
    const wm = saved.watermark
    if (wm && typeof wm === 'object') {
      if (typeof wm.enabled === 'boolean') merged.watermark.enabled = wm.enabled
      if (wm.type === 'text' || wm.type === 'image') merged.watermark.type = wm.type
      if (typeof wm.text === 'string') merged.watermark.text = wm.text.slice(0, 100)
      if (typeof wm.sizePercent === 'number') {
        merged.watermark.sizePercent = Math.min(50, Math.max(1, Math.round(wm.sizePercent)))
      }
      if (typeof wm.color === 'string' && /^#[0-9a-f]{6}$/i.test(wm.color)) {
        merged.watermark.color = wm.color
      }
      if (typeof wm.opacity === 'number') {
        merged.watermark.opacity = Math.min(1, Math.max(0, wm.opacity))
      }
      const VALID_POSITIONS: WatermarkPosition[] = [
        'top-left',
        'top-center-left',
        'top-center-right',
        'top-right',
        'middle-left',
        'middle-center-left',
        'middle-center-right',
        'middle-right',
        'bottom-left',
        'bottom-center-left',
        'bottom-center-right',
        'bottom-right',
      ]
      if (Array.isArray(wm.positions)) {
        const valid = wm.positions.filter(
          (pos): pos is WatermarkPosition =>
            typeof pos === 'string' && VALID_POSITIONS.includes(pos),
        )
        if (valid.length) merged.watermark.positions = [...new Set(valid)]
      } else if (typeof (wm as { position?: string }).position === 'string') {
        // 兼容旧版单值 position
        const legacy = (wm as { position?: string }).position
        if (legacy && VALID_POSITIONS.includes(legacy as WatermarkPosition)) {
          merged.watermark.positions = [legacy as WatermarkPosition]
        }
      }
      if (typeof wm.irregular === 'boolean') merged.watermark.irregular = wm.irregular
      if (
        typeof wm.rotation === 'number' &&
        Number.isFinite(wm.rotation) &&
        wm.rotation >= -180 &&
        wm.rotation <= 180
      ) {
        merged.watermark.rotation = Math.round(wm.rotation)
      }
    }

    // 调色参数逐项校验
    const cl = saved.color
    if (cl && typeof cl === 'object') {
      if (typeof cl.brightness === 'number') {
        merged.color.brightness = Math.min(200, Math.max(0, Math.round(cl.brightness)))
      }
      if (typeof cl.contrast === 'number') {
        merged.color.contrast = Math.min(200, Math.max(0, Math.round(cl.contrast)))
      }
      if (typeof cl.saturation === 'number') {
        merged.color.saturation = Math.min(200, Math.max(0, Math.round(cl.saturation)))
      }
      if (typeof cl.vibrance === 'number') {
        merged.color.vibrance = Math.min(100, Math.max(-100, Math.round(cl.vibrance)))
      }
      if (typeof cl.exposure === 'number') {
        merged.color.exposure = Math.min(100, Math.max(-100, Math.round(cl.exposure)))
      }
      if (typeof cl.hue === 'number') {
        merged.color.hue = Math.min(180, Math.max(-180, Math.round(cl.hue)))
      }
      if (typeof cl.noise === 'number') {
        merged.color.noise = Math.min(100, Math.max(0, Math.round(cl.noise)))
      }
      if (typeof cl.balance === 'number') {
        merged.color.balance = Math.min(100, Math.max(-100, Math.round(cl.balance)))
      }
      if (typeof cl.sepia === 'number') {
        merged.color.sepia = Math.min(100, Math.max(0, Math.round(cl.sepia)))
      }
      if (typeof cl.sharpen === 'number') {
        merged.color.sharpen = Math.min(100, Math.max(0, Math.round(cl.sharpen)))
      }
      if (typeof cl.blur === 'number') {
        merged.color.blur = Math.min(100, Math.max(0, Math.round(cl.blur)))
      }
    }

    // 常用尺寸预设校验
    const pf = saved.preset
    if (pf && typeof pf === 'object') {
      if (typeof pf.id === 'string') merged.preset.id = pf.id.slice(0, 50)
      if (typeof pf.width === 'number') {
        merged.preset.width = Math.min(12000, Math.max(1, Math.round(pf.width)))
      }
      if (typeof pf.height === 'number') {
        merged.preset.height = Math.min(12000, Math.max(1, Math.round(pf.height)))
      }
      if (pf.fit === 'cover' || pf.fit === 'contain') merged.preset.fit = pf.fit
    }

    // 本地抠图参数校验
    const co = saved.cutout
    if (co && typeof co === 'object') {
      if (typeof co.color === 'string' && /^#[0-9a-f]{6}$/i.test(co.color)) {
        merged.cutout.color = co.color
      }
      if (typeof co.tolerance === 'number') {
        merged.cutout.tolerance = Math.min(100, Math.max(0, Math.round(co.tolerance)))
      }
      if (typeof co.feather === 'number') {
        merged.cutout.feather = Math.min(100, Math.max(0, Math.round(co.feather)))
      }
    }

    // 老照片修复参数校验
    const rs = saved.restore
    if (rs && typeof rs === 'object') {
      if (typeof rs.denoise === 'number') {
        merged.restore.denoise = Math.min(100, Math.max(0, Math.round(rs.denoise)))
      }
      if (typeof rs.sharpen === 'number') {
        merged.restore.sharpen = Math.min(100, Math.max(0, Math.round(rs.sharpen)))
      }
      if (typeof rs.whiteBalance === 'number') {
        merged.restore.whiteBalance = Math.min(100, Math.max(0, Math.round(rs.whiteBalance)))
      }
      if (typeof rs.brightness === 'number') {
        merged.restore.brightness = Math.min(200, Math.max(0, Math.round(rs.brightness)))
      }
      if (typeof rs.contrast === 'number') {
        merged.restore.contrast = Math.min(200, Math.max(0, Math.round(rs.contrast)))
      }
      if (typeof rs.saturation === 'number') {
        merged.restore.saturation = Math.min(200, Math.max(0, Math.round(rs.saturation)))
      }
      if (typeof rs.ai === 'boolean') {
        merged.restore.ai = rs.ai
      }
    }
    return merged
  } catch {
    return defaults
  }
}

export interface TaskQueueOptions {
  /** 设置持久化键名（不同工具使用不同键，实现设置互相独立） */
  settingsKey?: string
  /** 该工具的默认设置覆盖项 */
  defaults?: Partial<ProcessSettings>
  /** 始终启用水印（水印工具专用） */
  alwaysWatermark?: boolean
  /** 是否应用调色参数（图片调色工具专用） */
  applyColor?: boolean
  /** 是否应用常用尺寸画框（常用尺寸工具专用） */
  presetFrame?: boolean
  /** 是否按九宫格切分（九宫格工具专用） */
  gridSplit?: boolean
  /** 是否应用本地抠图（本地抠图工具专用） */
  applyCutout?: boolean
  /** 是否应用老照片修复（图片修复工具专用） */
  applyRestore?: boolean
}

export function useTaskQueue(options: TaskQueueOptions = {}) {
  const settingsKey = options.settingsKey ?? SETTINGS_KEY
  const initialDefaults: ProcessSettings = { ...createDefaultSettings(), ...options.defaults }
  const tasks = ref<ImageTask[]>([])
  const settings = reactive<ProcessSettings>(loadSavedSettings(settingsKey, initialDefaults))
  if (options.alwaysWatermark) settings.watermark.enabled = true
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
        localStorage.setItem(settingsKey, JSON.stringify(settings))
      } catch {
        // 存储不可用（隐私模式/配额满）时静默忽略
      }
    },
    { deep: true },
  )

  /** 图片水印：解码后的图片与预览 URL */
  const watermarkImage = ref<HTMLImageElement | null>(null)
  const watermarkImageUrl = ref<string | null>(null)

  /** 设置图片水印文件 */
  async function setWatermarkImage(file: File): Promise<void> {
    const url = URL.createObjectURL(file)
    try {
      const img = await decodeImage(url)
      if (watermarkImageUrl.value) URL.revokeObjectURL(watermarkImageUrl.value)
      watermarkImageUrl.value = url
      watermarkImage.value = img
    } catch {
      URL.revokeObjectURL(url)
      throw new Error('水印图片解码失败')
    }
  }

  /** 移除图片水印 */
  function clearWatermarkImage() {
    if (watermarkImageUrl.value) URL.revokeObjectURL(watermarkImageUrl.value)
    watermarkImageUrl.value = null
    watermarkImage.value = null
  }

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

  /** 创建单个任务并入队 */
  function createTask(
    file: File,
    baseName: string,
    ext: string,
    isHeic: boolean,
    grid: GridSlice | null = null,
  ): ImageTask {
    const task: ImageTask = {
      id: genId(),
      file,
      baseName,
      ext,
      sourceUrl: URL.createObjectURL(file),
      sourceWidth: 0,
      sourceHeight: 0,
      status: 'pending',
      resultBlob: null,
      resultUrl: null,
      gridPreviewUrl: null,
      resultWidth: 0,
      resultHeight: 0,
      error: null,
      progress: 0,
      stage: '',
      isHeic,
      converting: isHeic,
      grid,
      createdAt: Date.now(),
    }
    tasks.value.push(task)
    // 返回响应式代理，后续异步回填尺寸/切片预览才能触发界面更新
    return tasks.value[tasks.value.length - 1]!
  }

  /** 九宫格切片预览上限，处理前预览不需要原图分辨率 */
  const GRID_PREVIEW_MAX = 1024

  /** 为九宫格任务生成对应切片的预览图 */
  async function createGridPreviews(list: ImageTask[], img: HTMLImageElement) {
    const gridTasks = list.filter((task) => task.grid)
    if (gridTasks.length === 0) return
    const W = img.naturalWidth
    const H = img.naturalHeight

    for (const task of gridTasks) {
      try {
        const grid = task.grid
        if (!grid) continue
        const sx = Math.round((grid.col * W) / grid.cols)
        const ex = Math.round(((grid.col + 1) * W) / grid.cols)
        const sy = Math.round((grid.row * H) / grid.rows)
        const ey = Math.round(((grid.row + 1) * H) / grid.rows)
        const sw = Math.max(1, ex - sx)
        const sh = Math.max(1, ey - sy)
        const scale = Math.min(1, GRID_PREVIEW_MAX / Math.max(sw, sh))
        const width = Math.max(1, Math.round(sw * scale))
        const height = Math.max(1, Math.round(sh * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) continue
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height)

        let blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/webp', 0.85),
        )
        if (!blob) {
          blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png'),
          )
        }
        let url: string | null = null
        if (blob) url = URL.createObjectURL(blob)
        else {
          try {
            url = canvas.toDataURL('image/png')
          } catch {
            url = null
          }
        }
        if (!url) continue
        if (task.gridPreviewUrl) URL.revokeObjectURL(task.gridPreviewUrl)
        task.gridPreviewUrl = url
      } catch {
        // 单张切片的预览生成失败不影响其余切片
      }
    }
  }

  /** 普通图片：解码一次并回填所有关联任务的尺寸 */
  function decodeDimensions(list: ImageTask[], sourceUrl: string) {
    decodeImage(sourceUrl)
      .then((img) => {
        for (const t of list) {
          t.sourceWidth = img.naturalWidth
          t.sourceHeight = img.naturalHeight
        }
        void createGridPreviews(list, img).catch(() => {})
      })
      .catch(() => {
        for (const t of list) {
          t.status = 'error'
          t.error = 'task.errorDecode'
        }
      })
  }

  /** HEIC：多个任务共享一次转换结果 */
  function convertHeicForTasks(file: File, list: ImageTask[]) {
    const promise = convertHeicToJpeg(file)
      .then(async (blob) => {
        const decodeUrl = URL.createObjectURL(blob)
        try {
          const img = await decodeImage(decodeUrl)
          for (const t of list) {
            const url = URL.createObjectURL(blob)
            URL.revokeObjectURL(t.sourceUrl)
            t.sourceUrl = url
            t.sourceWidth = img.naturalWidth
            t.sourceHeight = img.naturalHeight
          }
          void createGridPreviews(list, img).catch(() => {})
        } finally {
          URL.revokeObjectURL(decodeUrl)
        }
      })
      .catch(() => {
        for (const t of list) {
          t.status = 'error'
          t.error = 'task.errorHeic'
        }
      })
      .finally(() => {
        for (const t of list) t.converting = false
      })
    for (const t of list) conversions.set(t.id, promise)
  }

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
      const baseName = getBaseName(file.name)

      if (options.gridSplit) {
        // 九宫格：每张图片生成 3×3 共 9 个切片任务
        const rows = 3
        const cols = 3
        const gridTasks: ImageTask[] = []
        for (let i = 0; i < rows * cols; i++) {
          gridTasks.push(
            createTask(file, `${baseName}_${i + 1}`, ext, isHeic, {
              row: Math.floor(i / cols),
              col: i % cols,
              rows,
              cols,
            }),
          )
        }
        if (isHeic) {
          convertHeicForTasks(file, gridTasks)
        } else {
          decodeDimensions(gridTasks, gridTasks[0].sourceUrl)
        }
      } else {
        const task = createTask(file, baseName, ext, isHeic)
        if (isHeic) {
          convertHeicForTasks(file, [task])
        } else {
          decodeDimensions([task], task.sourceUrl)
        }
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
    if (t.gridPreviewUrl) URL.revokeObjectURL(t.gridPreviewUrl)
    if (t.resultUrl) URL.revokeObjectURL(t.resultUrl)
    tasks.value.splice(idx, 1)
  }

  /** 清空队列 */
  function clearAll() {
    if (isRunning.value) return
    conversions.clear()
    for (const t of tasks.value) {
      URL.revokeObjectURL(t.sourceUrl)
      if (t.gridPreviewUrl) URL.revokeObjectURL(t.gridPreviewUrl)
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
      const aiEnabled = Boolean(options.applyRestore && settings.restore.ai)
      if (aiEnabled) {
        task.stage = 'stage.aiModel'
        task.progress = 2
        await ensureAiFaceReady((fraction) => {
          task.progress = 2 + Math.min(3, fraction * 3)
          task.stage = 'stage.aiModel'
        })
        if (cancelRequested.value) throw new ProcessCancelledError()
      }
      const { blob, width, height } = await processImage(
        img,
        { ...settings, format: outFormat },
        {
          onProgress: (percent, stage) => {
            task.progress = percent
            task.stage = stage
          },
          shouldCancel: () => cancelRequested.value,
          watermark: settings.watermark.enabled
            ? { ...settings.watermark, image: watermarkImage.value }
            : null,
          color: options.applyColor ? settings.color : null,
          frame: options.presetFrame ? settings.preset : null,
          grid: task.grid,
          cutout: options.applyCutout ? settings.cutout : null,
          restore: options.applyRestore ? settings.restore : null,
          aiFaceRestore: aiEnabled
            ? async (canvas, onProgress, shouldCancel) => {
                if (shouldCancel()) throw new ProcessCancelledError()
                const result = await restoreFacesOnCanvas(canvas, onProgress, shouldCancel)
                return result.canvas
              }
            : undefined,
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
    watermarkImageUrl,
    addFiles,
    removeTask,
    clearAll,
    cancelProcessing,
    setWatermarkImage,
    clearWatermarkImage,
    processAll,
    reprocessAll,
    processTask,
  }
}
