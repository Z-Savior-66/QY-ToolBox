import type { ConcreteFormat, OutputFormat } from '@/types'

/** 格式化字节数为人类可读字符串 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  if (bytes < 0) return '-'
  const k = 1024
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1)
  const value = bytes / Math.pow(k, i)
  return `${value.toFixed(i === 0 ? 0 : 2)} ${units[i]}`
}

/** 计算压缩率百分比（原始 → 结果），正值表示体积减少 */
export function compressionRatio(sourceBytes: number, resultBytes: number): number {
  if (sourceBytes <= 0) return 0
  return ((sourceBytes - resultBytes) / sourceBytes) * 100
}

/** 解析实际输出格式：保持原格式时按源图类型（不支持的源格式回退 JPEG） */
export function resolveOutputFormat(format: OutputFormat, sourceType: string): ConcreteFormat {
  if (format !== 'original') return format
  if (/png/i.test(sourceType)) return 'image/png'
  if (/webp/i.test(sourceType)) return 'image/webp'
  return 'image/jpeg'
}

/** 根据 Blob 的实际 MIME 推断扩展名 */
export function blobToExt(blob: Blob | null): string {
  switch (blob?.type) {
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    case 'image/avif':
      return 'avif'
    case 'image/bmp':
      return 'bmp'
    case 'image/gif':
      return 'gif'
    case 'image/tiff':
      return 'tif'
    case 'image/x-icon':
      return 'ico'
    default:
      return 'jpg'
  }
}

/** 根据 Blob 的实际 MIME 推断展示名 */
export function blobToLabel(blob: Blob | null): string {
  switch (blob?.type) {
    case 'image/png':
      return 'PNG'
    case 'image/webp':
      return 'WebP'
    case 'image/avif':
      return 'AVIF'
    case 'image/bmp':
      return 'BMP'
    case 'image/gif':
      return 'GIF'
    case 'image/tiff':
      return 'TIFF'
    case 'image/x-icon':
      return 'ICO'
    default:
      return 'JPG'
  }
}

/** 从文件名中提取扩展名（小写，不含点） */
export function getFileExt(filename: string): string {
  const idx = filename.lastIndexOf('.')
  if (idx === -1) return ''
  return filename.slice(idx + 1).toLowerCase()
}

/** 去掉文件名中的扩展名 */
export function getBaseName(filename: string): string {
  const idx = filename.lastIndexOf('.')
  if (idx === -1) return filename
  return filename.slice(0, idx)
}

/** 判断文件是否是支持的图片类型 */
export function isSupportedImage(file: File): boolean {
  const supportedMime = /^image\/(jpeg|jpg|png|webp|gif|bmp|avif|heic|heif)$/i
  if (supportedMime.test(file.type)) return true
  // 某些系统对 webp/avif/heic 的 mime 支持不全，用扩展名兜底
  const ext = getFileExt(file.name)
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'].includes(ext)
}

/** 生成唯一 ID */
export function genId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}
