/** 图片编解码辅助：统一输出格式与 Canvas 导出 */
import { getFileExt } from './format'

export interface ImageOutputFormat {
  mime: string
  ext: string
}

/** 尽量沿用原图格式；无法编码的格式统一导出为 PNG */
export function getImageOutputFormat(file: File | null): ImageOutputFormat {
  const type = (file?.type ?? '').toLowerCase()
  if (type === 'image/jpeg' || type === 'image/jpg') return { mime: 'image/jpeg', ext: 'jpg' }
  if (type === 'image/webp') return { mime: 'image/webp', ext: 'webp' }
  if (type === 'image/png') return { mime: 'image/png', ext: 'png' }
  const ext = file ? getFileExt(file.name) : ''
  if (ext === 'jpg' || ext === 'jpeg') return { mime: 'image/jpeg', ext: 'jpg' }
  if (ext === 'webp') return { mime: 'image/webp', ext: 'webp' }
  return { mime: 'image/png', ext: 'png' }
}

/** 按 MIME 或扩展名判断是否为可处理的图片 */
export function isImageFile(file: File): boolean {
  return /^image\//.test(file.type) || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(file.name)
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'))
    image.src = src
  })
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('CANVAS_ENCODE_FAILED'))
      },
      mime,
      quality,
    )
  })
}
