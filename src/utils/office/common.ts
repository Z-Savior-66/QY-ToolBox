/** 办公辅助工具共用的文件、剪贴板与画布辅助函数 */
import { saveAs } from 'file-saver'

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  textarea.remove()
  if (!ok) throw new Error('COPY_FAILED')
}

export function downloadBlob(blob: Blob, fileName: string): void {
  saveAs(blob, fileName)
}

/** 聚焦输入框时全选已有内容，便于直接覆盖输入 */
export function selectAllOnFocus(event: FocusEvent): void {
  const target = event.target
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    if (target.value) target.select()
  }
}

export function readFileText(file: Blob): Promise<string> {
  return file.text()
}

export function readFileBuffer(file: Blob): Promise<ArrayBuffer> {
  return file.arrayBuffer()
}

export function readFileDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('READ_FAILED'))
    reader.readAsDataURL(file)
  })
}

export function loadImageFromFile(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('IMAGE_DECODE_FAILED'))
    }
    image.src = url
  })
}

export interface CanvasFromImageOptions {
  /** 最长边上限，超过时等比缩小，0 表示保持原尺寸 */
  maxSide?: number
  /** 透明背景填充白色，避免二维码等识别失败 */
  whiteBackground?: boolean
}

export function canvasFromImage(
  image: HTMLImageElement | ImageBitmap,
  options: CanvasFromImageOptions = {},
): HTMLCanvasElement {
  const sourceWidth = image.width
  const sourceHeight = image.height
  const maxSide = options.maxSide ?? 0
  const scale =
    maxSide > 0 ? Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight)) : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sourceWidth * scale))
  canvas.height = Math.max(1, Math.round(sourceHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('CANVAS_CONTEXT_UNAVAILABLE')
  if (options.whiteBackground !== false) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('CANVAS_EXPORT_FAILED'))
      },
      type,
      quality,
    )
  })
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function getBaseName(fileName: string): string {
  return fileName.replace(/\.[^.\\/]+$/, '') || 'file'
}

export function getExtension(fileName: string): string {
  const match = /\.([^.\\/]+)$/.exec(fileName)
  return match ? match[1].toLowerCase() : ''
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}m ${rest}s`
}

/** 文件路径中的非法字符替换为下划线，保留目录分隔符 */
export function sanitizeArchivePath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/(^|\/)\.\.(\/|$)/g, '$1_$2')
    .replace(/[\u0000-\u001f<>:"|?*]/g, '_')
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)
}

/** 在 WKWebView / 旧浏览器上兼容 Array.prototype.toSorted */
export function sortedCopy<T>(items: readonly T[], compare?: (a: T, b: T) => number): T[] {
  return [...items].sort(compare)
}
