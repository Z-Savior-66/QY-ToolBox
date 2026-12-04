import Pica from 'pica'
import type { ProcessSettings } from '@/types'

/** 解码图片文件为 HTMLImageElement */
export function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = url
  })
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

/** 把图片按设置绘制到 Canvas（包含旋转变换） */
function drawToCanvas(
  img: HTMLImageElement,
  settings: ProcessSettings,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  // 旋转后的"逻辑"尺寸（基于原图）
  const rotatedSize = getRotatedSize(img.naturalWidth, img.naturalHeight, settings.rotate)
  // 缩放后的最终尺寸
  const finalSize = getScaledSize(rotatedSize.width, rotatedSize.height, settings)

  const canvas = document.createElement('canvas')
  canvas.width = finalSize.width
  canvas.height = finalSize.height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')

  // 旋转：先平移到画布中心，旋转后再绘制
  ctx.save()
  ctx.translate(finalSize.width / 2, finalSize.height / 2)
  ctx.rotate((settings.rotate * Math.PI) / 180)

  // 在旋转后的坐标系中，图片应按"原图缩放后"的尺寸绘制
  // 由于 ctx 已旋转，绘制尺寸需要按"未旋转坐标系"下的尺寸
  const drawSize =
    settings.rotate === 90 || settings.rotate === 270
      ? { width: finalSize.height, height: finalSize.width }
      : { width: finalSize.width, height: finalSize.height }

  ctx.drawImage(img, -drawSize.width / 2, -drawSize.height / 2, drawSize.width, drawSize.height)
  ctx.restore()

  return { canvas, width: finalSize.width, height: finalSize.height }
}

/** 用 Pica 做高质量缩放（仅在确实需要缩放且尺寸变化较大时启用） */
async function highQualityResize(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  // 尺寸一致或源为空时直接返回
  if (source.width === targetWidth && source.height === targetHeight) return source
  if (source.width === 0 || source.height === 0) return source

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

/** Canvas → Blob（按目标格式与质量导出） */
function canvasToBlob(canvas: HTMLCanvasElement, format: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('图片导出失败'))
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

/** 处理一张图片：解码 → 旋转+缩放（Pica）→ 导出 Blob */
export async function processImage(
  img: HTMLImageElement,
  settings: ProcessSettings,
): Promise<ProcessResult> {
  // 先用 Canvas 完成旋转和初步缩放（保持比例）
  const { canvas: drawn, width: targetW, height: targetH } = drawToCanvas(img, settings)

  // 判断是否需要 Pica 二次处理：当目标尺寸比 drawn 大或更小，且差距明显时用 Pica 重采样提升质量
  // 这里 drawn 已经是最终尺寸，所以重新走一遍高质量路径：先按"旋转但未缩放"绘制，再用 Pica 缩放
  let finalCanvas = drawn
  if (settings.resizeMode !== 'original') {
    // 重新绘制：只旋转，不缩放
    const rotatedOnly = document.createElement('canvas')
    const rotatedSize = getRotatedSize(img.naturalWidth, img.naturalHeight, settings.rotate)
    rotatedOnly.width = rotatedSize.width
    rotatedOnly.height = rotatedSize.height
    const ctx = rotatedOnly.getContext('2d')
    if (ctx) {
      ctx.save()
      ctx.translate(rotatedSize.width / 2, rotatedSize.height / 2)
      ctx.rotate((settings.rotate * Math.PI) / 180)
      const drawSize =
        settings.rotate === 90 || settings.rotate === 270
          ? { width: rotatedSize.height, height: rotatedSize.width }
          : { width: rotatedSize.width, height: rotatedSize.height }
      ctx.drawImage(
        img,
        -drawSize.width / 2,
        -drawSize.height / 2,
        drawSize.width,
        drawSize.height,
      )
      ctx.restore()
      finalCanvas = await highQualityResize(rotatedOnly, targetW, targetH)
    }
  }

  const blob = await canvasToBlob(finalCanvas, settings.format, settings.quality)
  return { blob, width: targetW, height: targetH }
}
