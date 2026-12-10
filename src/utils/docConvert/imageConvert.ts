/** 图片转换：图片合成 PDF、图片 OCR 转 Excel */
import { getFileExt } from '@/utils/format'
import { resolveOcrLangPath } from '@/utils/office/ocr'
import {
  CanvasPdfBuilder,
  ConvertError,
  safeBase,
  type ConvertOutput,
  type ProgressFn,
} from './common'

export async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  const ext = file instanceof File ? getFileExt(file.name) : ''
  let source: Blob = file
  if (ext === 'heic' || ext === 'heif' || file.type === 'image/heic' || file.type === 'image/heif') {
    try {
      const { default: heic2any } = await import('heic2any')
      const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 })
      source = Array.isArray(result) ? result[0] : result
    } catch {
      throw new ConvertError('invalid-file', 'HEIC 解码失败')
    }
  }
  try {
    return await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(source)
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new ConvertError('invalid-file', '图片解码失败'))
        image.src = url
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

export function closeImage(image: ImageBitmap | HTMLImageElement): void {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
}

export interface ImageToPdfOptions {
  pageSize?: 'a4' | 'letter' | 'auto'
  margin?: number
  orientation?: 'auto' | 'portrait' | 'landscape'
}

const IMAGE_PAGE_SIZES: Record<'a4' | 'letter', [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

export async function imageToPdf(
  files: File[],
  options: ImageToPdfOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  if (!files.length) throw new ConvertError('empty')
  const mode = options.pageSize ?? 'a4'
  const margin = mode === 'auto' ? 0 : Math.max(0, Math.min(96, options.margin ?? 18))
  const builder = new CanvasPdfBuilder()
  for (let index = 0; index < files.length; index++) {
    const file = files[index]
    const image = await loadImage(file)
    const imageWidth = image.width
    const imageHeight = image.height
    if (!imageWidth || !imageHeight) {
      closeImage(image)
      throw new ConvertError('invalid-file')
    }
    let pageWidth: number
    let pageHeight: number
    if (mode === 'auto') {
      const maxSide = 1190
      const ratio = Math.min(1, maxSide / Math.max(imageWidth, imageHeight))
      pageWidth = imageWidth * 0.75 * ratio
      pageHeight = imageHeight * 0.75 * ratio
    } else {
      const portrait = imageHeight >= imageWidth
      const landscape =
        options.orientation === 'landscape' || (options.orientation !== 'portrait' && !portrait)
      const [shortSide, longSide] = IMAGE_PAGE_SIZES[mode]
      pageWidth = landscape ? longSide : shortSide
      pageHeight = landscape ? shortSide : longSide
    }
    const availableWidth = Math.max(1, pageWidth - margin * 2)
    const availableHeight = Math.max(1, pageHeight - margin * 2)
    const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight)
    const drawWidth = imageWidth * scale
    const drawHeight = imageHeight * scale
    const resolution = 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(pageWidth * resolution)
    canvas.height = Math.ceil(pageHeight * resolution)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      closeImage(image)
      throw new ConvertError('invalid-file')
    }
    ctx.scale(resolution, resolution)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, pageWidth, pageHeight)
    ctx.drawImage(
      image,
      (pageWidth - drawWidth) / 2,
      (pageHeight - drawHeight) / 2,
      drawWidth,
      drawHeight,
    )
    await builder.addPage(canvas, pageWidth, pageHeight)
    canvas.width = 0
    canvas.height = 0
    closeImage(image)
    onProgress?.((index + 1) / files.length)
  }
  const bytes = await builder.save()
  const first = files[0]
  const base = files.length === 1 ? safeBase(first.name) : '图片合并'
  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    fileName: `${base}.pdf`,
  }
}

/* --------------------------------- OCR 转 Excel -------------------------------- */

interface OcrWord {
  text: string
  left: number
  top: number
  width: number
  height: number
}

interface OcrLine {
  top: number
  height: number
  words: OcrWord[]
}

export interface ImageToExcelOptions {
  language?: 'chi_sim+eng' | 'chi_sim' | 'eng'
  layout?: 'table' | 'text'
}

function parseTsv(tsv: string): OcrLine[] {
  const groups = new Map<string, OcrWord[]>()
  for (const row of tsv.split('\n')) {
    if (!row.trim()) continue
    const fields = row.split('\t')
    if (fields.length < 12 || fields[0] === 'level') continue
    const confidence = Number(fields[10])
    const text = fields.slice(11).join('\t').trim()
    if (!text || !Number.isFinite(confidence) || confidence < 25) continue
    const key = `${fields[2]}-${fields[3]}-${fields[4]}`
    const word: OcrWord = {
      text,
      left: Number(fields[6]) || 0,
      top: Number(fields[7]) || 0,
      width: Number(fields[8]) || 0,
      height: Number(fields[9]) || 0,
    }
    const list = groups.get(key)
    if (list) list.push(word)
    else groups.set(key, [word])
  }
  const lines: OcrLine[] = []
  for (const words of groups.values()) {
    words.sort((a, b) => a.left - b.left)
    lines.push({
      top: Math.min(...words.map((word) => word.top)),
      height: Math.max(...words.map((word) => word.top + word.height)) -
        Math.min(...words.map((word) => word.top)),
      words,
    })
  }
  lines.sort((a, b) => a.top - b.top)
  return lines
}

function median(values: number[]): number {
  if (!values.length) return 16
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function isCjkChar(char: string | undefined): boolean {
  if (!char) return false
  return /[⺀-鿿　-〿＀-￯]/.test(char)
}

function joinWords(words: OcrWord[]): string {
  let text = ''
  let end = Number.NEGATIVE_INFINITY
  for (const word of words) {
    if (
      text &&
      word.left - end > Math.max(4, word.height * 0.28) &&
      !isCjkChar(text[text.length - 1]) &&
      !isCjkChar(word.text[0])
    ) {
      text += ' '
    }
    text += word.text
    end = word.left + word.width
  }
  return text.trim()
}

function linesToRows(lines: OcrLine[], layout: 'table' | 'text'): string[][] {
  const height = median(lines.flatMap((line) => line.words.map((word) => word.height)))
  if (layout === 'text') {
    return lines.map((line) => [joinWords(line.words)]).filter((row) => row[0])
  }
  const split = (line: OcrLine): { left: number; text: string }[] => {
    const cells: { words: OcrWord[]; left: number }[] = []
    let group: OcrWord[] = []
    for (const word of line.words) {
      if (!group.length) {
        group = [word]
        continue
      }
      const prev = group[group.length - 1]
      const gap = word.left - (prev.left + prev.width)
      if (gap > Math.max(10, height * 1.2)) {
        cells.push({ words: group, left: group[0].left })
        group = [word]
      } else {
        group.push(word)
      }
    }
    if (group.length) cells.push({ words: group, left: group[0].left })
    return cells
      .map((cell) => ({ left: cell.left, text: joinWords(cell.words) }))
      .filter((cell) => cell.text)
  }
  const rows = lines.map(split).filter((row) => row.length)
  if (!rows.length) return []
  const starts = rows.flatMap((row) => row.map((cell) => Math.round(cell.left))).sort((a, b) => a - b)
  const clusters: number[] = []
  for (const start of starts) {
    const last = clusters[clusters.length - 1]
    if (last === undefined || start - last > Math.max(18, height * 1.3)) clusters.push(start)
  }
  const matrix: string[][] = []
  for (const row of rows) {
    const values = new Array<string>(clusters.length).fill('')
    for (const cell of row) {
      let best = 0
      let distance = Number.POSITIVE_INFINITY
      for (let column = 0; column < clusters.length; column++) {
        const current = Math.abs(clusters[column] - cell.left)
        if (current < distance) {
          distance = current
          best = column
        }
      }
      values[best] = values[best] ? `${values[best]} ${cell.text}` : cell.text
    }
    if (values.some((value) => value)) matrix.push(values)
  }
  return matrix
}

export async function imageToExcel(
  file: File,
  options: ImageToExcelOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const image = await loadImage(file)
  let canvas: HTMLCanvasElement
  try {
    const sourceWidth = image.width
    const sourceHeight = image.height
    const upscale = Math.min(2, Math.max(1, 1600 / Math.max(sourceWidth, sourceHeight)))
    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(sourceWidth * upscale))
    canvas.height = Math.max(1, Math.round(sourceHeight * upscale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ConvertError('invalid-file')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  } finally {
    closeImage(image)
  }

  const base = safeBase(file.name)
  type TesseractModule = typeof import('tesseract.js')
  const mod = (await import('tesseract.js')) as TesseractModule & { default?: TesseractModule }
  const Tesseract = mod.default ?? mod
  const prefix = import.meta.env.BASE_URL || '/'
  let worker: Awaited<ReturnType<TesseractModule['createWorker']>> | null = null
  const langPath = await resolveOcrLangPath([options.language ?? 'chi_sim+eng'], prefix)
  try {
    try {
      worker = await Tesseract.createWorker(options.language ?? 'chi_sim+eng', 1, {
        workerPath: `${prefix}tesseract/worker.min.js`,
        corePath: `${prefix}tesseract`,
        langPath,
        gzip: true,
        logger: (message) => {
          if (message.status === 'recognizing text') {
            onProgress?.(0.15 + message.progress * 0.85)
          } else {
            onProgress?.(message.progress * 0.15)
          }
        },
      })
    } catch {
      throw new ConvertError('ocr-model')
    }
    await worker.setParameters({ preserve_interword_spaces: '1' })
    const result = await worker.recognize(canvas, {}, { tsv: true })
    const tsv = result.data.tsv ?? ''
    const lines = parseTsv(tsv)
    const rows = linesToRows(lines, options.layout ?? 'table')
    if (!rows.length) throw new ConvertError('no-text')
    const XLSX = await import('xlsx')
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    const widths: number[] = []
    for (const row of rows) {
      row.forEach((value, column) => {
        const length = value.replace(/[⺀-鿿＀-￯]/g, 'aa').length
        widths[column] = Math.min(60, Math.max(widths[column] ?? 8, length + 2))
      })
    }
    sheet['!cols'] = widths.map((width) => ({ wch: width }))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, '识别结果')
    const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array', compression: true })
    onProgress?.(1)
    return {
      blob: new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      fileName: `${base}-识别结果.xlsx`,
    }
  } finally {
    if (worker) await worker.terminate()
    canvas.width = 0
    canvas.height = 0
  }
}
