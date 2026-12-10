/** 扫描件或图片 OCR 转 Word：逐页本地识别后按段落写入 DOCX */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { getFileExt } from '@/utils/format'
import { pdfjs } from '@/utils/pdfPreview'
import { createOcrWorker, type OcrWorker } from '@/utils/office/ocr'
import { ConvertError, safeBase, type ConvertOutput, type ProgressFn } from './common'
import { closeImage, loadImage } from './imageConvert'

export interface OcrToWordOptions {
  language?: 'chi_sim+eng' | 'chi_sim' | 'eng'
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || getFileExt(file.name).toLowerCase() === 'pdf'
}

async function canvasFromImage(file: File): Promise<HTMLCanvasElement> {
  const image = await loadImage(file)
  try {
    const width = image.width
    const height = image.height
    if (!width || !height) throw new ConvertError('invalid-file')
    const scale = Math.max(1, Math.min(2.5, 2400 / Math.max(width, height)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ConvertError('invalid-file')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    closeImage(image)
  }
}

async function canvasFromPdfPage(page: PDFPageProxy): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 })
  const scale = Math.max(1.2, Math.min(2.5, 2000 / Math.max(base.width, base.height)))
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ConvertError('invalid-file')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return canvas
}

function pageLines(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export async function ocrToWord(
  files: File[],
  options: OcrToWordOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  if (!files.length) throw new ConvertError('empty')
  const language = options.language ?? 'chi_sim+eng'
  const font = 'Microsoft YaHei'
  let progressBase = 0
  let progressSpan = 1
  let worker: OcrWorker | null = null
  try {
    worker = await createOcrWorker(language.split('+'), (state) => {
      if (state.stage === 'recognizing') {
        onProgress?.(Math.min(1, progressBase + state.progress * progressSpan))
      }
    })
  } catch {
    throw new ConvertError('ocr-model')
  }

  const sections: { lines: string[] }[] = []
  try {
    for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
      const file = files[fileIndex]
      progressBase = fileIndex / files.length
      progressSpan = 1 / files.length
      if (isPdf(file)) {
        let doc: PDFDocumentProxy
        try {
          doc = await pdfjs.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
          }).promise
        } catch (error) {
          const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
          throw new ConvertError(name === 'PasswordException' ? 'encrypted' : 'invalid-file')
        }
        try {
          for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex += 1) {
            const page = await doc.getPage(pageIndex + 1)
            const canvas = await canvasFromPdfPage(page)
            try {
              const result = await worker.recognize(canvas, {}, { text: true })
              sections.push({ lines: pageLines(result.data.text ?? '') })
            } finally {
              canvas.width = 0
              canvas.height = 0
              page.cleanup()
            }
          }
        } finally {
          await doc.destroy()
        }
      } else {
        const canvas = await canvasFromImage(file)
        try {
          const result = await worker.recognize(canvas, {}, { text: true })
          sections.push({ lines: pageLines(result.data.text ?? '') })
        } finally {
          canvas.width = 0
          canvas.height = 0
        }
      }
    }
  } finally {
    if (worker) await worker.terminate()
  }

  if (!sections.some((section) => section.lines.length)) throw new ConvertError('no-text')
  const { Document, Packer, PageBreak, Paragraph, TextRun } = await import('docx')
  const children: InstanceType<typeof Paragraph>[] = []
  sections.forEach((section, index) => {
    section.lines.forEach((line) => {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22, font })],
          spacing: { after: 100, line: 300 },
        }),
      )
    })
    if (index < sections.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }))
    }
  })
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font, size: 22, color: '111827' },
        },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } },
        },
        children,
      },
    ],
  })
  const blob = await Packer.toBlob(doc)
  onProgress?.(1)
  const base = files.length === 1 ? safeBase(files[0].name) : 'OCR识别结果'
  return {
    blob,
    fileName: `${base}-Word.docx`,
  }
}
