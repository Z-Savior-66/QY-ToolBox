/** 任务状态 */
export type TaskStatus = 'pending' | 'processing' | 'done' | 'error'

/** 输出图片格式（original 表示保持源图格式） */
export type OutputFormat =
  | 'original'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/avif'
  | 'image/bmp'
  | 'image/gif'
  | 'image/tiff'
  | 'image/x-icon'

/** 实际可导出的具体格式（不含 original） */
export type ConcreteFormat = Exclude<OutputFormat, 'original'>

/** 旋转角度（顺时针，-180 ~ 180） */
export type RotateDeg = number

/** 缩放模式（dimensions 表示宽高一起指定） */
export type ResizeMode = 'original' | 'percent' | 'width' | 'height' | 'dimensions' | 'maxSide'

/** 水印类型 */
export type WatermarkType = 'text' | 'image'

/** 水印位置（4 列 × 3 行，共 12 个位置点） */
export type WatermarkPosition =
  | 'top-left'
  | 'top-center-left'
  | 'top-center-right'
  | 'top-right'
  | 'middle-left'
  | 'middle-center-left'
  | 'middle-center-right'
  | 'middle-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-center-left'
  | 'bottom-center-right'
  | 'bottom-right'

/** 图片转 GIF 设置 */
export interface GifSettings {
  /** 帧间隔（毫秒） */
  delay: number
  /** 输出宽度（px，0 表示原始最大宽度） */
  width: number
  /** 背景色（#rrggbb） */
  background: string
  /** 调色板颜色数（64/128/256） */
  colors: number
  /** 是否循环播放 */
  loop: boolean
}

/** 老照片修复参数 */
export interface RestoreSettings {
  /** 降噪 0~100 */
  denoise: number
  /** 锐化 0~100 */
  sharpen: number
  /** 白平衡（去色偏）0~100 */
  whiteBalance: number
  /** 亮度 0~200，100 原样 */
  brightness: number
  /** 对比度 0~200，100 原样 */
  contrast: number
  /** 饱和度 0~200，100 原样 */
  saturation: number
  /** 是否启用 AI 人脸修复 */
  ai: boolean
}

/** 图片拼接设置 */
export interface StitchSettings {
  /** 拼接方向 */
  direction: 'vertical' | 'horizontal'
  /** 图片间距（px） */
  gap: number
  /** 背景色（#rrggbb） */
  background: string
  /** 输出格式 */
  format: 'image/png' | 'image/jpeg' | 'image/webp'
  /** 有损格式质量 0.01~1 */
  quality: number
}

/** 本地抠图参数（按背景色去除相近像素） */
export interface CutoutSettings {
  /** 要去除的背景色（#rrggbb） */
  color: string
  /** 颜色容差 0~100 */
  tolerance: number
  /** 边缘平滑 0~100 */
  feather: number
}

/** 九宫格切片信息 */
export interface GridSlice {
  row: number
  col: number
  rows: number
  cols: number
}

/** 常用尺寸预设画框 */
export interface PresetFrame {
  /** 预设 ID */
  id: string
  /** 目标宽度 */
  width: number
  /** 目标高度 */
  height: number
  /** 适配方式：cover 裁剪填充 / contain 完整显示（白边） */
  fit: 'cover' | 'contain'
}

/** 调色参数（100 / 0 表示保持原样） */
export interface ColorAdjustments {
  /** 亮度百分比（0~200，100 = 原样） */
  brightness: number
  /** 对比度百分比（0~200，100 = 原样） */
  contrast: number
  /** 饱和度百分比（0~200，100 = 原样） */
  saturation: number
  /** 鲜艳度（-100~100，0 = 原样；低饱和区域增强更明显） */
  vibrance: number
  /** 曝光（-100~100，0 = 原样；按 ±2 档光圈换算亮度） */
  exposure: number
  /** 色调偏移角度（-180~180，0 = 原样） */
  hue: number
  /** 噪点强度（0~100） */
  noise: number
  /** 色彩范围/色彩平衡（-100 冷 ~ 100 暖，0 = 原样） */
  balance: number
  /** 棕褐色强度（0~100） */
  sepia: number
  /** 锐化强度（0~100） */
  sharpen: number
  /** 模糊强度（0~100） */
  blur: number
}

/** 水印设置 */
export interface WatermarkSettings {
  /** 是否启用水印 */
  enabled: boolean
  /** 水印类型 */
  type: WatermarkType
  /** 文字水印内容 */
  text: string
  /** 字号/水印宽度占图片宽度的百分比（1~50） */
  sizePercent: number
  /** 文字颜色（#rrggbb） */
  color: string
  /** 不透明度 0~1 */
  opacity: number
  /** 位置（可多选，至少一个） */
  positions: WatermarkPosition[]
  /** 不规则水印：随机位置与随机旋转，忽略位置选择 */
  irregular: boolean
  /** 旋转角度（-180~180） */
  rotation: number
}

/** 处理参数 */
export interface ProcessSettings {
  /** 输出格式 */
  format: OutputFormat
  /** 压缩质量 0~1（仅对 jpeg/webp 生效） */
  quality: number
  /** 旋转角度 */
  rotate: RotateDeg
  /** 缩放模式 */
  resizeMode: ResizeMode
  /** 百分比缩放（resizeMode=percent 时生效，范围 1~100） */
  percent: number
  /** 目标宽度（resizeMode=width 时生效） */
  width: number
  /** 目标高度（resizeMode=height 时生效） */
  height: number
  /** 最长边（resizeMode=maxSide 时生效，等比缩放使最长边不超此值） */
  maxSide: number
  /** 是否锁定宽高比（缩放时保持原比例） */
  lockAspect: boolean
  /** 是否生成完整多尺寸 ICO（独立开关） */
  icoFull: boolean
  /** 需要单独生成的 ICO 尺寸（多选，与 icoFull 相互独立） */
  icoSizes: number[]
  /** 水印设置 */
  watermark: WatermarkSettings
  /** 调色参数（图片调色工具使用） */
  color: ColorAdjustments
  /** 常用尺寸预设（常用尺寸工具使用） */
  preset: PresetFrame
  /** 本地抠图参数（本地抠图工具使用） */
  cutout: CutoutSettings
  /** 老照片修复参数（图片修复工具使用） */
  restore: RestoreSettings
}

/** 单个图片任务 */
export interface ImageTask {
  /** 唯一 ID */
  id: string
  /** 原始文件 */
  file: File
  /** 原始文件名（不含扩展名） */
  baseName: string
  /** 原始文件扩展名（小写，不含点） */
  ext: string
  /** 原始图片预览 URL（object URL） */
  sourceUrl: string
  /** 原始图片宽度 */
  sourceWidth: number
  /** 原始图片高度 */
  sourceHeight: number
  /** 任务状态 */
  status: TaskStatus
  /** 处理结果 Blob */
  resultBlob: Blob | null
  /** 处理结果预览 URL（object URL） */
  resultUrl: string | null
  /** 九宫格切片预览 URL（处理前展示对应切片，object URL） */
  gridPreviewUrl: string | null
  /** 处理结果宽度 */
  resultWidth: number
  /** 处理结果高度 */
  resultHeight: number
  /** 错误信息（status=error 时） */
  error: string | null
  /** 处理进度 0-100 */
  progress: number
  /** 当前处理阶段描述（如「缩放中」） */
  stage: string
  /** 是否为 HEIC/HEIF 文件 */
  isHeic: boolean
  /** HEIC 是否正在转换为可解码格式 */
  converting: boolean
  /** 九宫格切片信息（九宫格工具使用，普通任务为 null） */
  grid: GridSlice | null
  /** 加入队列时间戳 */
  createdAt: number
}

/** 任务列表统计 */
export interface QueueStats {
  total: number
  pending: number
  processing: number
  done: number
  error: number
  /** 原始总字节数（已完成的任务） */
  sourceBytes: number
  /** 处理后总字节数（已完成的任务） */
  resultBytes: number
}
