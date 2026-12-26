import { shallowRef, watch } from 'vue'

/** 跨工具流转的产物类型标识 */
export type HandoffKind =
  | 'image'
  | 'audio'
  | 'video'
  | 'subtitle'
  | 'pdf'
  | 'text'
  | 'json'
  | 'markdown'

export const HANDOFF_KINDS: HandoffKind[] = [
  'image',
  'audio',
  'video',
  'subtitle',
  'pdf',
  'text',
  'json',
  'markdown',
]

/** 调用方传入的流转载荷：文件（File / Blob，可多个）或文本 */
export interface HandoffInit {
  kind: HandoffKind
  /** 文件产物，Blob 会被包装为带名称的 File */
  files?: (File | Blob)[]
  /** 文本产物 */
  text?: string
  /** 建议文件名（文本产物命名或单个 Blob 的文件名） */
  name?: string
  /** MIME 类型 */
  mime?: string
}

/** 归一化后的流转载荷 */
export interface HandoffPayload {
  kind: HandoffKind
  files: File[]
  text: string | null
  name: string
  mime: string
}

/** 总线上待消费的一次流转 */
export interface HandoffEnvelope {
  id: number
  /** 目标工具 ID，与 ToolEntry.id 一致，如 video/subtitleEditor */
  target: string
  source: string | null
  payload: HandoffPayload
}

/** 选项判定的产物描述（不实际构造文件） */
export interface HandoffMeta {
  kind: HandoffKind
  /** 文件数量；文本产物默认按 1 计 */
  count?: number
}

export interface HandoffTargetRule {
  target: string
  /** 至少需要的文件数，例如拼接至少两张图片 */
  minFiles?: number
  /** 最多接受的文件数，例如证件照一次只能处理一张 */
  maxFiles?: number
}

export interface HandoffRule {
  kind: HandoffKind
  targets: HandoffTargetRule[]
}

export interface HandoffTargetOption {
  target: string
}

const KIND_MIME: Record<HandoffKind, string> = {
  image: 'image/png',
  audio: 'audio/mpeg',
  video: 'video/mp4',
  subtitle: 'text/plain',
  pdf: 'application/pdf',
  text: 'text/plain',
  json: 'application/json',
  markdown: 'text/markdown',
}

const KIND_EXT: Record<HandoffKind, string> = {
  image: 'png',
  audio: 'mp3',
  video: 'mp4',
  subtitle: 'srt',
  pdf: 'pdf',
  text: 'txt',
  json: 'json',
  markdown: 'md',
}

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf',
  'application/json': 'json',
  'text/plain': 'txt',
  'text/markdown': 'md',
}

/** 扩展名到 MIME 的反向索引，用于从显式文件名推断类型 */
const EXT_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_EXT).map(([mime, ext]) => [ext, mime]),
)

function blobFileName(
  kind: HandoffKind,
  blob: Blob,
  index: number,
  total: number,
  preferred?: string,
): string {
  const mime = blob.type.split(';')[0].trim().toLowerCase()
  const ext = MIME_EXT[mime] ?? KIND_EXT[kind]
  if (preferred) {
    if (total === 1) return preferred
    const base = preferred.replace(/\.[^.]+$/, '') || kind
    return `${base}-${index + 1}.${ext}`
  }
  return total > 1 ? `${kind}-${index + 1}.${ext}` : `${kind}.${ext}`
}

/**
 * 归一化流转载荷：把 Blob 包装成带名称的 File，并确保至少包含文件或文本。
 * 无有效产物时返回 null。
 */
export function createHandoffPayload(init: HandoffInit): HandoffPayload | null {
  if (!HANDOFF_KINDS.includes(init.kind)) return null
  const items = init.files ?? []
  const files: File[] = []
  items.forEach((item, index) => {
    if (item instanceof File) {
      files.push(item)
      return
    }
    if (item instanceof Blob) {
      const name = blobFileName(init.kind, item, index, items.length, init.name)
      const type = item.type || init.mime || KIND_MIME[init.kind]
      files.push(new File([item], name, { type }))
    }
  })
  const text = typeof init.text === 'string' ? init.text : null
  if (!files.length && (text === null || text.length === 0)) return null
  const mime = init.mime ?? files[0]?.type ?? KIND_MIME[init.kind]
  const name = init.name ?? files[0]?.name ?? `handoff.${KIND_EXT[init.kind]}`
  return { kind: init.kind, files, text, name, mime }
}

/** 文件产物：Blob 或带文件名的 Blob */
export type BlobHandoffItem = Blob | { blob: Blob; name?: string }

export interface BlobHandoffBuilderOptions {
  /** 单个产物使用的建议文件名 */
  name?: () => string | undefined
  /** Blob 缺少 MIME 时的回退类型 */
  mime?: string
  /** 没有任何产物时的错误信息 */
  emptyMessage?: string
}

type BlobHandoffCandidates = readonly (BlobHandoffItem | null | undefined)[] | null | undefined
type BlobHandoffResult = BlobHandoffItem | BlobHandoffCandidates

function isBlobHandoffItem(
  value: BlobHandoffItem | null | undefined,
): value is BlobHandoffItem {
  return value instanceof Blob || (!!value && value.blob instanceof Blob)
}

function mimeFromFileName(name: string): string | undefined {
  const dot = name.lastIndexOf('.')
  if (dot === -1) return undefined
  return EXT_MIME[name.slice(dot + 1).toLowerCase()]
}

/**
 * 生成文件型流转载荷构造器：发送时才读取产物，统一处理命名、
 * MIME 回退与空结果报错，避免各工具重复同一段样板。
 * 产物需要逐段编码时可传入异步读取函数。
 */
export function createBlobHandoffBuilder(
  kind: HandoffKind,
  resolve: () => BlobHandoffResult,
  options?: BlobHandoffBuilderOptions,
): () => HandoffInit
export function createBlobHandoffBuilder(
  kind: HandoffKind,
  resolve: () => Promise<BlobHandoffResult>,
  options?: BlobHandoffBuilderOptions,
): () => Promise<HandoffInit>
export function createBlobHandoffBuilder(
  kind: HandoffKind,
  resolve: () => BlobHandoffResult | Promise<BlobHandoffResult>,
  options: BlobHandoffBuilderOptions = {},
): () => HandoffInit | Promise<HandoffInit> {
  const build = (raw: BlobHandoffResult): HandoffInit => {
    const candidates: (BlobHandoffItem | null | undefined)[] =
      raw == null
        ? []
        : Array.isArray(raw)
          ? [...(raw as readonly (BlobHandoffItem | null | undefined)[])]
          : [raw as BlobHandoffItem]
    // 保留原始下标，未命名文件按其在列表中的位置编号
    const valid: { item: BlobHandoffItem; index: number }[] = []
    candidates.forEach((item, index) => {
      if (isBlobHandoffItem(item)) valid.push({ item, index })
    })
    if (!valid.length) throw new Error(options.emptyMessage ?? '没有可发送的结果')

    const preferred = options.name?.()
    const fallbackMime = options.mime ?? KIND_MIME[kind]
    const single = valid.length === 1
    const files = valid.map(({ item, index }) => {
      const blob = item instanceof Blob ? item : item.blob
      const explicitName = item instanceof Blob ? undefined : item.name
      const desiredName = explicitName ?? (single ? preferred : undefined)
      // 已是 File 且无需改名时原样保留
      if (blob instanceof File && !desiredName && blob.type) return blob
      const name = desiredName ?? blobFileName(kind, blob, index, candidates.length, preferred)
      const type = blob.type || mimeFromFileName(name) || fallbackMime
      return new File([blob], name, { type })
    })
    const first = files[0]
    return {
      kind,
      files,
      mime: first.type || fallbackMime,
      ...(single ? { name: preferred ?? first.name } : {}),
    }
  }
  return () => {
    const result = resolve()
    return result instanceof Promise ? result.then(build) : build(result)
  }
}

/* ---------- 推荐映射：来源工具 -> 兼容的下游工具 ---------- */

const imageEditTargets: HandoffTargetRule[] = [
  { target: 'image/image' },
  { target: 'image/watermark' },
  { target: 'image/color' },
  { target: 'image/stitch', minFiles: 2 },
  { target: 'image/inpaint' },
  { target: 'image/imageCrop' },
]

const imagePipelineTargets: HandoffTargetRule[] = [
  { target: 'image/idPhoto', maxFiles: 1 },
  { target: 'image/watermark' },
  { target: 'image/image' },
  { target: 'image/stitch', minFiles: 2 },
  { target: 'convert/imageToPdf' },
]

const audioPipelineTargets: HandoffTargetRule[] = [
  { target: 'audio/format' },
  { target: 'audio/loudness' },
  { target: 'audio/compress' },
  { target: 'audio/transcribe' },
]

const jsonTargets: HandoffTargetRule[] = [
  { target: 'office/textDiff' },
  { target: 'office/jsonEditor' },
  { target: 'dev/jsonDiff' },
  { target: 'security/base64' },
  { target: 'security/url' },
]

const plainTextTargets: HandoffTargetRule[] = [
  { target: 'office/textDiff' },
  { target: 'security/base64' },
  { target: 'security/url' },
]

const markdownTargets: HandoffTargetRule[] = [
  { target: 'office/textDiff' },
  { target: 'office/markdownEditor' },
  { target: 'security/base64' },
  { target: 'security/url' },
]

function imageRule(): HandoffRule[] {
  return [{ kind: 'image', targets: imageEditTargets }]
}

function imagePipelineRule(): HandoffRule[] {
  return [{ kind: 'image', targets: imagePipelineTargets }]
}

function audioRule(): HandoffRule[] {
  return [{ kind: 'audio', targets: audioPipelineTargets }]
}

function jsonRule(): HandoffRule[] {
  return [{ kind: 'json', targets: jsonTargets }]
}

function textRule(): HandoffRule[] {
  return [{ kind: 'text', targets: plainTextTargets }]
}

function markdownRule(): HandoffRule[] {
  return [{ kind: 'markdown', targets: markdownTargets }]
}

/**
 * 各来源工具可发送到的下游工具。规则按产物类型匹配，
 * 展示前会按文件数量过滤 minFiles 并排除来源自身。
 */
export const HANDOFF_RECOMMENDATIONS: Record<string, HandoffRule[]> = {
  // 语音转文字 -> 字幕编辑 -> 视频字幕烧录
  'audio/transcribe': [{ kind: 'subtitle', targets: [{ target: 'video/subtitleEditor' }] }],
  'video/subtitleEditor': [{ kind: 'subtitle', targets: [{ target: 'video/subtitle' }] }],

  // PDF 转图 / PDF 提取图片 / 长图切分 / 视频抽帧 -> 图片工具
  'convert/pdfToImage': imageRule(),
  'doc/pdfExtractImages': imageRule(),
  'image/longSplit': imageRule(),
  'video/frames': imageRule(),

  // 图片抠图 / 放大 / 消除 / 裁剪 / 调色 -> 证件照 / 水印 / 压缩 / 拼接 / 图片转 PDF
  'image/cutout': imagePipelineRule(),
  'image/aiCutout': imagePipelineRule(),
  'image/aiUpscale': imagePipelineRule(),
  'image/inpaint': imagePipelineRule(),
  'image/imageCrop': imagePipelineRule(),
  'image/color': imagePipelineRule(),

  // 音频裁剪 / 降噪 / 合并 / 变调 -> 格式转换 / 响度标准化 / 压缩 / 语音转文字
  'audio/trim': audioRule(),
  'audio/denoise': audioRule(),
  'audio/merge': audioRule(),
  'audio/speed': audioRule(),

  // JSON / Markdown / 文本输出 -> 文本对比 / JSON 编辑器 / JSON 对比 / 编解码
  'convert/excelToJson': jsonRule(),
  'office/jsonEditor': jsonRule(),
  'dev/yamlJson': [...jsonRule(), ...textRule()],
  'dev/xmlJson': [...jsonRule(), ...textRule()],
  'dev/tomlJson': [...jsonRule(), ...textRule()],
  'dev/jsonPath': jsonRule(),
  'convert/pdfToMarkdown': markdownRule(),
  'convert/wordToMarkdown': markdownRule(),
  'convert/excelToMarkdown': markdownRule(),
  'convert/htmlToMarkdown': markdownRule(),
  'office/markdownEditor': markdownRule(),
  'convert/pdfToText': textRule(),
  'convert/wordToTxt': textRule(),
  'convert/excelToTxt': textRule(),
  'convert/excelToCsv': textRule(),
  'office/textDedupe': textRule(),
  'office/imageOcr': textRule(),
  'office/multiLangOcr': textRule(),
  'office/zhConvert': textRule(),
  'office/pinyin': textRule(),
  'dev/jsonToCode': textRule(),
}

/** 依据来源工具与产物类型返回兼容的下游工具，保持规则顺序并去重 */
export function getHandoffTargets(
  sourceId: string,
  meta: HandoffMeta | null | undefined,
): HandoffTargetOption[] {
  if (!sourceId || !meta) return []
  const rules = HANDOFF_RECOMMENDATIONS[sourceId]
  if (!rules) return []
  const count = meta.count ?? 1
  const seen = new Set<string>()
  const options: HandoffTargetOption[] = []
  for (const rule of rules) {
    if (rule.kind !== meta.kind) continue
    for (const item of rule.targets) {
      if (item.target === sourceId) continue
      if (count < (item.minFiles ?? 1)) continue
      if (item.maxFiles !== undefined && count > item.maxFiles) continue
      if (seen.has(item.target)) continue
      seen.add(item.target)
      options.push({ target: item.target })
    }
  }
  return options
}

/* ---------- 流转总线 ---------- */

/** 当前待消费的流转；一次性消费后清空 */
const pending = shallowRef<HandoffEnvelope | null>(null)
let seq = 0
let navigator: ((toolId: string) => void) | null = null

/** App 外壳注册工具切换函数，供总线在发送后切换界面 */
export function registerToolNavigator(fn: ((toolId: string) => void) | null) {
  navigator = fn
}

/**
 * 发送产物到目标工具：写入待消费载荷并切换工具，
 * 目标工具通过 useHandoffTarget 或 consumeHandoff 一次性取走。
 */
export function sendToolHandoff(
  target: string,
  init: HandoffInit,
  source?: string | null,
): HandoffEnvelope | null {
  const payload = createHandoffPayload(init)
  if (!target || !payload) return null
  const envelope: HandoffEnvelope = {
    id: ++seq,
    target,
    source: source ?? null,
    payload,
  }
  pending.value = envelope
  navigator?.(target)
  return envelope
}

/** 查看待消费载荷（不消费） */
export function peekHandoff(target?: string): HandoffEnvelope | null {
  const envelope = pending.value
  if (!envelope) return null
  if (target && envelope.target !== target) return null
  return envelope
}

/** 一次性消费载荷；目标不匹配时保留原载荷 */
export function consumeHandoff(target?: string): HandoffPayload | null {
  const envelope = pending.value
  if (!envelope) return null
  if (target && envelope.target !== target) return null
  pending.value = null
  return envelope.payload
}

/** 清空待消费载荷 */
export function resetHandoff() {
  pending.value = null
}

/**
 * 目标工具接入总线：当有待消费载荷指向本工具时自动取走并调用 handler。
 * targetId 可传函数，便于同一组件承载多个子功能（随 props 变化）。
 */
export function useHandoffTarget(
  targetId: string | (() => string | null | undefined),
  handler: (payload: HandoffPayload, envelope: HandoffEnvelope) => void | Promise<void>,
) {
  const resolveTarget = () => (typeof targetId === 'function' ? targetId() : targetId)
  watch(
    [pending, resolveTarget],
    ([envelope, id]) => {
      if (!envelope || !id || envelope.target !== id) return
      pending.value = null
      try {
        const result = handler(envelope.payload, envelope)
        if (result && typeof (result as Promise<void>).then === 'function') {
          ;(result as Promise<void>).catch((error) => {
            console.error('[handoff] 自动载入失败', error)
          })
        }
      } catch (error) {
        console.error('[handoff] 自动载入失败', error)
      }
    },
    { immediate: true, flush: 'post' },
  )
}
