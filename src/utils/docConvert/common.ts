/** 文档转换共用工具：错误类型、文本解码、画布 PDF 构建 */
import JSZip from 'jszip'
import type { PDFDocument as PDFDocumentType } from 'pdf-lib'
import { getBaseName } from '@/utils/format'

export type ConvertErrorCode =
  | 'encrypted'
  | 'wrong-password'
  | 'no-text'
  | 'legacy-format'
  | 'empty'
  | 'invalid-file'
  | 'ocr-model'
  | 'too-large'

export class ConvertError extends Error {
  readonly code: ConvertErrorCode

  constructor(code: ConvertErrorCode, message: string = code) {
    super(message)
    this.name = 'ConvertError'
    this.code = code
  }
}

/** 将第三方库错误归一为可提示的错误码 */
export function normalizeConvertError(error: unknown): ConvertError {
  if (error instanceof ConvertError) return error
  if (error && typeof error === 'object') {
    const name = 'name' in error ? String(error.name) : ''
    const code = 'code' in error ? String(error.code) : ''
    const message = 'message' in error ? String(error.message) : ''
    if (/PasswordException|EncryptedPDFError|encrypted/i.test(`${name} ${code} ${message}`)) {
      return new ConvertError('encrypted', message)
    }
    if (/legacy-binary-format/i.test(`${code} ${message}`)) {
      return new ConvertError('legacy-format', message)
    }
    if (error instanceof Error) return new ConvertError('invalid-file', error.message)
  }
  return new ConvertError('invalid-file', String(error))
}

/** 多文件产物中的单个文件，用于打包下载与跨工具流转 */
export interface ConvertPart {
  name: string
  blob: Blob
}

export interface ConvertOutput {
  blob: Blob
  fileName: string
  /** 多文件产物（如 PDF 转图、提取图片）的原始分片 */
  parts?: ConvertPart[]
}

export type ProgressFn = (progress: number) => void

export function safeBase(name: string): string {
  return getBaseName(name).replace(/[\\/:*?"<>|]+/g, '_').trim() || '文档'
}

export function bytesToBlob(bytes: Uint8Array | ArrayBuffer, type: string): Blob {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return new Blob([data], { type })
}

/** 兼容 UTF-8 / UTF-16 / GB18030 的文本解码 */
export function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  }
  const offset = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(offset))
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes)
    } catch {
      return new TextDecoder('utf-8').decode(bytes)
    }
  }
}

export async function readFileText(file: Blob): Promise<string> {
  return decodeText(await file.arrayBuffer())
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = 'image/jpeg',
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new ConvertError('invalid-file', '画布导出失败'))
      },
      type,
      quality,
    )
  })
}

/** JPEG 不支持透明，导出前铺白底避免出现黑块 */
export function flattenCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const output = document.createElement('canvas')
  output.width = canvas.width
  output.height = canvas.height
  const ctx = output.getContext('2d')
  if (!ctx) return canvas
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, output.width, output.height)
  ctx.drawImage(canvas, 0, 0)
  return output
}

export async function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return canvasToBlob(flattenCanvas(canvas), 'image/jpeg', quality)
}

/** 逐页把画布写入 PDF，避免同时持有全部页面画布 */
export class CanvasPdfBuilder {
  private pdf: PDFDocumentType | null = null

  private async ensure(): Promise<PDFDocumentType> {
    if (!this.pdf) {
      const { PDFDocument } = await import('pdf-lib')
      this.pdf = await PDFDocument.create()
    }
    return this.pdf
  }

  async addPage(canvas: HTMLCanvasElement, widthPt: number, heightPt: number): Promise<void> {
    const pdf = await this.ensure()
    const jpeg = await canvasToJpeg(canvas)
    const image = await pdf.embedJpg(new Uint8Array(await jpeg.arrayBuffer()))
    const page = pdf.addPage([widthPt, heightPt])
    page.drawImage(image, { x: 0, y: 0, width: widthPt, height: heightPt })
  }

  async save(): Promise<Uint8Array> {
    const pdf = await this.ensure()
    return pdf.save()
  }
}

/** 产物重名时追加序号；已存在同名序号时继续递增，避免生成新的冲突名 */
function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let index = 2
  let candidate = `${base} (${index})${extension}`
  while (used.has(candidate)) {
    index += 1
    candidate = `${base} (${index})${extension}`
  }
  used.add(candidate)
  return candidate
}

/** 多文件产物按文件名去重命名，保持原始顺序 */
export function dedupeConvertOutputs(outputs: readonly ConvertOutput[]): ConvertPart[] {
  const used = new Set<string>()
  return outputs.map((output) => ({
    name: uniqueName(output.fileName, used),
    blob: output.blob,
  }))
}

/** 汇总多个转换结果的图片分片并去重命名，保持原始顺序 */
export function mergeConvertParts(outputs: readonly ConvertOutput[]): ConvertPart[] {
  const used = new Set<string>()
  return outputs.flatMap((output) => output.parts ?? []).map((part) => ({
    name: uniqueName(part.name, used),
    blob: part.blob,
  }))
}

/**
 * 打包逐文件转换结果。keepParts 时保留原始分片，
 * 供跨工具流转一次发送多张图片。
 */
export async function buildBatchOutput(
  outputs: readonly ConvertOutput[],
  zipName: string,
  keepParts = false,
): Promise<ConvertOutput> {
  const zipped = await zipOutputs(dedupeConvertOutputs(outputs), zipName)
  if (!keepParts) return zipped
  const parts = mergeConvertParts(outputs)
  return parts.length ? { ...zipped, parts } : zipped
}

export async function zipOutputs(
  files: { name: string; blob: Blob }[],
  zipName: string,
): Promise<ConvertOutput> {
  const zip = new JSZip()
  for (const file of files) zip.file(file.name, file.blob)
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return { blob, fileName: zipName }
}

/** 把列宽（Excel 字符宽度）换算为画布像素 */
export function excelColumnWidthToPx(width: number): number {
  return Math.round(width * 7.5 + 5)
}
