/** 提取 PDF 页面中的内嵌位图，基于 pdfjs 解码后的图像对象 */
import type { PDFPageProxy } from 'pdfjs-dist'
import { pdfjs } from '@/utils/pdfPreview'
import {
  ConvertError,
  canvasToBlob,
  safeBase,
  zipOutputs,
  type ConvertOutput,
  type ProgressFn,
} from './common'

export interface PdfImageExtractOptions {
  /** 最小边长（像素），小于该值的图像会被忽略 */
  minSide?: number
}

export interface PdfImagesResult extends ConvertOutput {
  count: number
}

interface PdfImageObject {
  width?: number
  height?: number
  kind?: number
  data?: Uint8Array | Uint8ClampedArray
  bitmap?: ImageBitmap
}

function drawImageObject(image: unknown): HTMLCanvasElement | null {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    canvas.getContext('2d')?.drawImage(image, 0, 0)
    return canvas
  }
  if (!image || typeof image !== 'object') return null
  const source = image as PdfImageObject
  if (source.bitmap instanceof ImageBitmap) {
    const canvas = document.createElement('canvas')
    canvas.width = source.bitmap.width
    canvas.height = source.bitmap.height
    canvas.getContext('2d')?.drawImage(source.bitmap, 0, 0)
    return canvas
  }
  const width = source.width ?? 0
  const height = source.height ?? 0
  if (!width || !height || !source.data) return null

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  if (source.kind === pdfjs.ImageKind.RGBA_32BPP) {
    const rgba =
      source.data instanceof Uint8ClampedArray
        ? source.data
        : new Uint8ClampedArray(source.data.buffer, source.data.byteOffset, width * height * 4)
    ctx.putImageData(new ImageData(rgba, width, height), 0, 0)
    return canvas
  }

  const output = ctx.createImageData(width, height)
  const pixels = output.data
  if (source.kind === pdfjs.ImageKind.RGB_24BPP) {
    for (let index = 0; index < width * height; index += 1) {
      pixels[index * 4] = source.data[index * 3]
      pixels[index * 4 + 1] = source.data[index * 3 + 1]
      pixels[index * 4 + 2] = source.data[index * 3 + 2]
      pixels[index * 4 + 3] = 255
    }
  } else if (source.kind === pdfjs.ImageKind.GRAYSCALE_1BPP) {
    const rowBytes = Math.ceil(width / 8)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const byte = source.data[y * rowBytes + (x >> 3)] ?? 0
        const value = byte & (0x80 >> (x & 7)) ? 0 : 255
        const offset = (y * width + x) * 4
        pixels[offset] = value
        pixels[offset + 1] = value
        pixels[offset + 2] = value
        pixels[offset + 3] = 255
      }
    }
  } else {
    return null
  }
  ctx.putImageData(output, 0, 0)
  return canvas
}

function resolveObject(page: PDFPageProxy, id: string): Promise<unknown> {
  return new Promise((resolve) => {
    let settled = false
    const done = (value: unknown) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    try {
      page.objs.get(id, done)
    } catch {
      done(null)
      return
    }
    // 未被操作符列表解析的对象不会触发回调，避免单张图卡住整页
    window.setTimeout(() => done(null), 3000)
  })
}

export async function extractPdfImages(
  file: Blob,
  options: PdfImageExtractOptions = {},
  onProgress?: ProgressFn,
): Promise<PdfImagesResult> {
  const minSide = Math.max(0, options.minSide ?? 0)
  const data = new Uint8Array(await file.arrayBuffer())
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>
  try {
    doc = await pdfjs.getDocument({ data }).promise
  } catch (error) {
    const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
    if (name === 'PasswordException') throw new ConvertError('encrypted')
    throw new ConvertError('invalid-file')
  }

  const base = safeBase(file instanceof File ? file.name : '文档')
  const results: { name: string; blob: Blob }[] = []
  try {
    for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex += 1) {
      const page = await doc.getPage(pageIndex + 1)
      const operatorList = await page.getOperatorList()
      const objectIds = new Set<string>()
      const inlineImages: unknown[] = []
      for (let index = 0; index < operatorList.fnArray.length; index += 1) {
        const fn = operatorList.fnArray[index]
        const args = operatorList.argsArray[index]
        if (
          fn === pdfjs.OPS.paintImageXObject ||
          fn === pdfjs.OPS.paintImageXObjectRepeat
        ) {
          if (typeof args[0] === 'string') objectIds.add(args[0])
        } else if (fn === pdfjs.OPS.paintInlineImageXObject) {
          inlineImages.push(args[0])
        }
      }

      const images: unknown[] = []
      for (const id of objectIds) images.push(await resolveObject(page, id))
      images.push(...inlineImages)
      let imageIndex = 0
      for (const image of images) {
        const canvas = drawImageObject(image)
        if (!canvas) continue
        if (canvas.width < 1 || canvas.height < 1) {
          canvas.width = 0
          canvas.height = 0
          continue
        }
        if (Math.min(canvas.width, canvas.height) < minSide) {
          canvas.width = 0
          canvas.height = 0
          continue
        }
        imageIndex += 1
        const blob = await canvasToBlob(canvas, 'image/png')
        canvas.width = 0
        canvas.height = 0
        results.push({
          name: `${base}-第${pageIndex + 1}页-图${imageIndex}.png`,
          blob,
        })
      }
      page.cleanup()
      onProgress?.((pageIndex + 1) / doc.numPages)
    }
  } finally {
    await doc.destroy()
  }

  if (!results.length) throw new ConvertError('no-text')
  if (results.length === 1) {
    return { blob: results[0].blob, fileName: results[0].name, count: 1, parts: results }
  }
  const output = await zipOutputs(results, `${base}-内嵌图片.zip`)
  return { ...output, count: results.length, parts: results }
}
