/** PDF OCR：pdfjs 渲染页面，tesseract 识别，pdf-lib 叠加不可见文字层 */
import fontUrl from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff2?url'
import { createOcrWorker, type OcrWorker } from './office/ocr'

export interface PdfOcrProgress {
  stage: 'engine' | 'font' | 'page' | 'ocr'
  page: number
  total: number
  progress: number
}

export interface PdfOcrOptions {
  languages: string[]
  onProgress?: (progress: PdfOcrProgress) => void
  shouldCancel?: () => boolean
}

export interface PdfOcrResult {
  blob: Blob
  pages: number
  textLength: number
}

let fontBytesPromise: Promise<Uint8Array> | null = null
/** 中文子集字体只在需要时加载一次 */
function loadCjkFont(): Promise<Uint8Array> {
  if (!fontBytesPromise) {
    fontBytesPromise = fetch(fontUrl)
      .then((response) => {
        if (!response.ok) throw new Error('字体加载失败')
        return response.arrayBuffer()
      })
      .then((buffer) => new Uint8Array(buffer))
      .catch((error) => {
        fontBytesPromise = null
        throw error
      })
  }
  return fontBytesPromise
}

function cancelled(options: PdfOcrOptions) {
  return options.shouldCancel?.() === true
}

/**
 * 生成可搜索 PDF。原页面保持不变，仅追加透明文字层。
 * 页面旋转通过 viewport 坐标映射与文字旋转抵消。
 */
export async function makePdfSearchable(
  file: File,
  options: PdfOcrOptions,
): Promise<PdfOcrResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const [{ PDFDocument, rgb, degrees }, { default: fontkit }] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
  ])

  const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false })
  pdfDoc.registerFontkit(fontkit)

  options.onProgress?.({ stage: 'font', page: 0, total: 0, progress: 0 })
  const fontBytes = await loadCjkFont()
  const font = await pdfDoc.embedFont(fontBytes, { subset: true })

  const { pdfjs } = await import('./pdfPreview')
  const loadingTask = pdfjs.getDocument({ data: bytes.slice() })
  const source = await loadingTask.promise
  const total = source.numPages
  let worker: OcrWorker | null = null
  let textLength = 0

  try {
    options.onProgress?.({ stage: 'engine', page: 0, total, progress: 0 })
    worker = await createOcrWorker(options.languages, (update) => {
      options.onProgress?.({
        stage: 'ocr',
        page: 0,
        total,
        progress: update.progress,
      })
    })
    if (cancelled(options)) throw new Error('CANCELLED')

    for (let index = 1; index <= total; index++) {
      if (cancelled(options)) throw new Error('CANCELLED')
      options.onProgress?.({ stage: 'page', page: index, total, progress: 0 })

      const page = await source.getPage(index)
      const base = page.getViewport({ scale: 1 })
      const maxSide = Math.max(base.width, base.height)
      const scale = Math.min(3, Math.max(1.5, 2200 / Math.max(1, maxSide)))
      const viewport = page.getViewport({ scale })

      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('无法创建 OCR 画布')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      if (cancelled(options)) {
        page.cleanup()
        throw new Error('CANCELLED')
      }

      const result = await worker.recognize(canvas, {}, { blocks: true })
      const target = pdfDoc.getPage(index - 1)
      const rotation = ((target.getRotation().angle % 360) + 360) % 360
      const blocks = result.data.blocks ?? []
      for (const block of blocks) {
        for (const paragraph of block.paragraphs) {
          for (const line of paragraph.lines) {
            const text = line.text.replace(/\s+/g, ' ').trim()
            if (!text || line.confidence < 25) continue
            const box = line.bbox
            const boxWidth = (box.x1 - box.x0) / scale
            const boxHeight = (box.y1 - box.y0) / scale
            if (boxWidth <= 0 || boxHeight <= 0) continue

            let size = Math.max(1.2, boxHeight * 0.92)
            const naturalWidth = font.widthOfTextAtSize(text, size)
            if (naturalWidth > boxWidth && naturalWidth > 0) {
              size = Math.max(1, size * (boxWidth / naturalWidth))
            }
            const [x, y] = viewport.convertToPdfPoint(box.x0, box.y1)
            target.drawText(text, {
              x,
              y,
              size,
              font,
              color: rgb(0, 0, 0),
              opacity: 0,
              rotate: degrees(rotation),
            })
            textLength += text.length
          }
        }
      }

      canvas.width = 0
      canvas.height = 0
      page.cleanup()
      options.onProgress?.({ stage: 'page', page: index, total, progress: 1 })
    }

    const output = await pdfDoc.save({ useObjectStreams: true })
    return {
      blob: new Blob([output], { type: 'application/pdf' }),
      pages: total,
      textLength,
    }
  } finally {
    if (worker) {
      try {
        await worker.terminate()
      } catch {
        // 忽略终止异常
      }
    }
    await source.destroy()
  }
}
