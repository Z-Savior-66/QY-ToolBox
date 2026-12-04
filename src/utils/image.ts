import Pica from 'pica'
import type { ProcessSettings } from '@/types'

/** 画布尺寸上限：超出后自动等比缩小，避免超大图导致内存溢出或 Canvas 尺寸超限 */
const MAX_SIDE = 12000
const MAX_AREA = 50_000_000 // 5000 万像素

/** 处理被用户取消 */
export class ProcessCancelledError extends Error {
  constructor() {
    super('已取消')
    this.name = 'ProcessCancelledError'
  }
}

export interface ProcessOptions {
  /** 进度回调：百分比 0-100 与当前阶段 */
  onProgress?: (percent: number, stage: string) => void
  /** 返回 true 时中止处理（在阶段边界检查） */
  shouldCancel?: () => boolean
}

function checkCancelled(options?: ProcessOptions) {
  if (options?.shouldCancel?.()) throw new ProcessCancelledError()
}

/** 解码图片文件为 HTMLImageElement */
export function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = url
  })
}

/** HEIC/HEIF 转换为 JPEG Blob（浏览器原生无法解码 HEIC） */
export async function convertHeicToJpeg(file: Blob): Promise<Blob> {
  const { default: heic2any } = await import('heic2any')
  const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
  const blob = Array.isArray(result) ? result[0] : result
  if (!blob) throw new Error('HEIC 转换失败')
  return blob
}

/** 计算旋转后的画布尺寸 */
function getRotatedSize(width: number, height: number, rotate: 0 | 90 | 180 | 270) {
  return rotate === 90 || rotate === 270
    ? { width: height, height: width }
    : { width, height }
}

/** 计算缩放后的尺寸 */
function getScaledSize(
  width: number,
  height: number,
  settings: ProcessSettings,
): { width: number; height: number } {
  const { resizeMode, percent, width: targetW, height: targetH, maxSide, lockAspect } = settings
  const aspect = width / height

  switch (resizeMode) {
    case 'original':
      return { width, height }
    case 'percent': {
      const scale = Math.max(1, Math.min(100, percent)) / 100
      return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      }
    }
    case 'width': {
      const w = Math.max(1, Math.round(targetW))
      return lockAspect ? { width: w, height: Math.round(w / aspect) } : { width: w, height }
    }
    case 'height': {
      const h = Math.max(1, Math.round(targetH))
      return lockAspect ? { width: Math.round(h * aspect), height: h } : { width, height: h }
    }
    case 'maxSide': {
      const max = Math.max(1, Math.round(maxSide))
      const currentMax = Math.max(width, height)
      if (currentMax <= max) return { width, height }
      const scale = max / currentMax
      return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      }
    }
  }
}

/** 限制输出尺寸在安全范围内（超大图内存保护） */
function clampSize(width: number, height: number): { width: number; height: number } {
  let scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  if (width * height * scale * scale > MAX_AREA) {
    scale = Math.sqrt(MAX_AREA / (width * height))
  }
  if (scale >= 1) return { width, height }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** 把图片旋转并绘制到指定尺寸的 Canvas */
function drawRotated(
  img: HTMLImageElement,
  rotate: ProcessSettings['rotate'],
  size: { width: number; height: number },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')

  // 平移到画布中心，旋转后再按未旋转坐标系下的尺寸绘制
  ctx.save()
  ctx.translate(size.width / 2, size.height / 2)
  ctx.rotate((rotate * Math.PI) / 180)

  const drawSize =
    rotate === 90 || rotate === 270
      ? { width: size.height, height: size.width }
      : { width: size.width, height: size.height }

  ctx.drawImage(img, -drawSize.width / 2, -drawSize.height / 2, drawSize.width, drawSize.height)
  ctx.restore()

  return canvas
}

/** 用 Pica 做高质量缩放 */
async function highQualityResize(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  const target = document.createElement('canvas')
  target.width = targetWidth
  target.height = targetHeight

  const pica = new Pica({ features: ['js', 'wasm', 'cib'] })
  await pica.resize(source, target, {
    quality: 3, // 最高质量（lanczos3）
    unsharpAmount: 80,
    unsharpRadius: 0.6,
    unsharpThreshold: 2,
  })
  return target
}

/** 缩放：优先 Pica，失败时降级为 Canvas 双线性缩放（容错） */
async function resizeWithFallback(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  if (source.width === targetWidth && source.height === targetHeight) return source
  if (source.width === 0 || source.height === 0) return source

  try {
    return await highQualityResize(source, targetWidth, targetHeight)
  } catch {
    const target = document.createElement('canvas')
    target.width = targetWidth
    target.height = targetHeight
    const ctx = target.getContext('2d')
    if (!ctx) throw new Error('缩放失败')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight)
    return target
  }
}

/** Canvas → Blob（按目标格式与质量导出；格式不支持时降级为 JPEG） */
function canvasToBlob(canvas: HTMLCanvasElement, format: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
          return
        }
        // 目标格式不受支持（如部分浏览器的 WebP）时降级为 JPEG
        if (format !== 'image/jpeg') {
          canvas.toBlob(
            (fallback) => {
              if (fallback) resolve(fallback)
              else reject(new Error('图片导出失败'))
            },
            'image/jpeg',
            quality,
          )
        } else {
          reject(new Error('图片导出失败'))
        }
      },
      format,
      format === 'image/png' ? undefined : quality,
    )
  })
}

export interface ProcessResult {
  blob: Blob
  width: number
  height: number
}

/** 处理一张图片：旋转 + 缩放（Pica）→ 导出 Blob，支持进度回调与取消 */
export async function processImage(
  img: HTMLImageElement,
  settings: ProcessSettings,
  options?: ProcessOptions,
): Promise<ProcessResult> {
  const report = (percent: number, stage: string) => options?.onProgress?.(percent, stage)

  checkCancelled(options)
  report(5, '准备中')

  const rotatedSize = getRotatedSize(img.naturalWidth, img.naturalHeight, settings.rotate)
  const scaled = getScaledSize(rotatedSize.width, rotatedSize.height, settings)
  const finalSize = clampSize(scaled.width, scaled.height)
  const needsResize =
    finalSize.width !== rotatedSize.width || finalSize.height !== rotatedSize.height

  let finalCanvas: HTMLCanvasElement
  if (needsResize) {
    // 先按旋转后的原尺寸绘制，再用 Pica 高质量重采样到目标尺寸
    report(15, '绘制中')
    checkCancelled(options)
    const rotatedOnly = drawRotated(img, settings.rotate, rotatedSize)

    report(35, '缩放中')
    checkCancelled(options)
    finalCanvas = await resizeWithFallback(rotatedOnly, finalSize.width, finalSize.height)
    report(85, '缩放完成')
  } else {
    report(30, '绘制中')
    checkCancelled(options)
    finalCanvas = drawRotated(img, settings.rotate, finalSize)
    report(85, '绘制完成')
  }

  checkCancelled(options)
  report(90, '导出中')
  const blob = await canvasToBlob(finalCanvas, settings.format, settings.quality)
  report(100, '完成')

  return { blob, width: finalCanvas.width, height: finalCanvas.height }
}
