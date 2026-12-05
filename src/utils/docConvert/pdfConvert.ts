/** PDF 转 Office / 文本 / 图片，以及 PDF 版本转换 */
import { parsePageRanges } from '@/utils/pdf'
import { qpdfRun } from '@/utils/qpdf'
import {
  ConvertError,
  bytesToBlob,
  canvasToBlob,
  safeBase,
  zipOutputs,
  type ConvertOutput,
  type ProgressFn,
} from './common'

interface PdfTextItem {
  text: string
  x: number
  y: number
  width: number
  fontSize: number
  bold: boolean
}

interface PdfLine {
  x: number
  y: number
  fontSize: number
  items: PdfTextItem[]
  text: string
}

interface PdfPageAnalysis {
  widthPt: number
  heightPt: number
  lines: PdfLine[]
}

interface PdfAnalysis {
  pages: PdfPageAnalysis[]
  hasText: boolean
}

type PdfJs = typeof import('@/utils/pdfPreview')['pdfjs']

async function openPdf(file: Blob): Promise<{
  pdfjs: PdfJs
  doc: Awaited<ReturnType<PdfJs['getDocument']>['promise']>
}> {
  const { pdfjs } = await import('@/utils/pdfPreview')
  const data = new Uint8Array(await file.arrayBuffer())
  try {
    const task = pdfjs.getDocument({ data })
    const doc = await task.promise
    return { pdfjs, doc }
  } catch (error) {
    if (error && typeof error === 'object' && 'name' in error) {
      const name = String(error.name)
      if (name === 'PasswordException') throw new ConvertError('encrypted')
    }
    throw new ConvertError('invalid-file')
  }
}

function isCjk(char: string | undefined): boolean {
  if (!char) return false
  return /[⺀-鿿　-〿＀-￯]/.test(char)
}

function joinItems(items: PdfTextItem[]): string {
  let text = ''
  let end = Number.NEGATIVE_INFINITY
  let prevSize = 0
  for (const item of items) {
    if (!item.text) continue
    if (text) {
      const gap = item.x - end
      const first = item.text[0]
      const last = text[text.length - 1]
      if (
        gap > Math.max(1.2, Math.min(prevSize, item.fontSize) * 0.16) &&
        !/\s/.test(last) &&
        !/\s/.test(first) &&
        !isCjk(last) &&
        !isCjk(first)
      ) {
        text += ' '
      }
    }
    text += item.text
    end = item.x + item.width
    prevSize = item.fontSize
  }
  return text.replace(/\s+/g, ' ').trim()
}

function buildLine(items: PdfTextItem[], y: number): PdfLine | null {
  const sorted = items.filter((item) => item.text).sort((a, b) => a.x - b.x)
  if (!sorted.length) return null
  const sizes = sorted.map((item) => item.fontSize).sort((a, b) => a - b)
  const fontSize = sizes[Math.floor(sizes.length / 2)] || 10
  return {
    x: Math.min(...sorted.map((item) => item.x)),
    y,
    fontSize,
    items: sorted,
    text: joinItems(sorted),
  }
}

async function analyzePdf(file: Blob, onProgress?: ProgressFn): Promise<PdfAnalysis> {
  const { pdfjs, doc } = await openPdf(file)
  try {
    const pages: PdfPageAnalysis[] = []
    for (let index = 0; index < doc.numPages; index++) {
      const page = await doc.getPage(index + 1)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const styles = content.styles ?? {}
      const items: PdfTextItem[] = []
      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str) continue
        const transform = pdfjs.Util.transform(viewport.transform, raw.transform)
        const fontSize = Math.hypot(transform[2], transform[3]) || raw.height || 10
        const style = styles[raw.fontName]
        const family = style?.fontFamily ?? ''
        items.push({
          text: raw.str,
          x: transform[4],
          y: transform[5],
          width: raw.width,
          fontSize,
          bold: /bold|black|heavy|semibold|demi/i.test(`${family} ${raw.fontName}`),
        })
      }
      items.sort((a, b) => a.y - b.y || a.x - b.x)
      const lines: PdfLine[] = []
      let group: PdfTextItem[] = []
      let groupY = 0
      const flush = () => {
        const line = buildLine(group, groupY)
        if (line) lines.push(line)
        group = []
      }
      for (const item of items) {
        if (!group.length) {
          group = [item]
          groupY = item.y
          continue
        }
        const last = group[group.length - 1]
        const tolerance = Math.max(2, Math.min(last.fontSize, item.fontSize) * 0.55)
        if (Math.abs(item.y - groupY) <= tolerance) {
          group.push(item)
          groupY = (groupY * (group.length - 1) + item.y) / group.length
        } else {
          flush()
          group = [item]
          groupY = item.y
        }
      }
      flush()
      lines.sort((a, b) => a.y - b.y)
      pages.push({
        widthPt: viewport.width,
        heightPt: viewport.height,
        lines: lines.filter((line) => line.text),
      })
      page.cleanup()
      onProgress?.((index + 1) / doc.numPages)
    }
    return { pages, hasText: pages.some((page) => page.lines.length > 0) }
  } finally {
    await doc.destroy()
  }
}

function assertText(analysis: PdfAnalysis): void {
  if (!analysis.hasText) throw new ConvertError('no-text')
}

export async function pdfToText(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const analysis = await analyzePdf(file, onProgress)
  assertText(analysis)
  const text = analysis.pages
    .map((page) => page.lines.map((line) => line.text).join('\n'))
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return {
    blob: bytesToBlob(new TextEncoder().encode(`${text}\n`), 'text/plain;charset=utf-8'),
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}-文本.txt`,
  }
}

export async function pdfToWord(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const analysis = await analyzePdf(file, onProgress)
  assertText(analysis)
  const { Document, Packer, Paragraph, TextRun } = await import('docx')
  const font = 'Microsoft YaHei'
  const sections = analysis.pages.map((page) => {
    const children: InstanceType<typeof Paragraph>[] = []
    let prev: PdfLine | null = null
    for (const line of page.lines) {
      const runs: InstanceType<typeof TextRun>[] = []
      let end = Number.NEGATIVE_INFINITY
      let prevSize = 0
      for (const item of line.items) {
        if (!item.text) continue
        if (runs.length) {
          const gap = item.x - end
          const first = item.text[0]
          const lastRun = item.text
          if (
            gap > Math.max(1.2, Math.min(prevSize, item.fontSize) * 0.16) &&
            !/\s/.test(first) &&
            !isCjk(lastRun) &&
            !isCjk(first)
          ) {
            runs.push(new TextRun({ text: ' ', size: Math.round(item.fontSize * 2), font }))
          }
        }
        runs.push(
          new TextRun({
            text: item.text,
            bold: item.bold,
            size: Math.max(8, Math.min(96, Math.round(item.fontSize * 2))),
            font,
          }),
        )
        end = item.x + item.width
        prevSize = item.fontSize
      }
      if (!runs.length) continue
      const gap = prev ? (prev.y - line.y - prev.fontSize * 1.2) * 20 : 0
      children.push(
        new Paragraph({
          children: runs,
          indent: { left: Math.max(0, Math.round(line.x * 20)) },
          spacing: { before: Math.max(0, Math.min(400, Math.round(gap))), after: 0 },
        }),
      )
      prev = line
    }
    return {
      properties: {
        page: {
          size: {
            width: Math.max(100, Math.round(page.widthPt * 20)),
            height: Math.max(100, Math.round(page.heightPt * 20)),
          },
          margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0, gutter: 0 },
        },
      },
      children: children.length ? children : [new Paragraph('')],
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
    sections,
  })
  const blob = await Packer.toBlob(doc)
  return {
    blob,
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}-Word.docx`,
  }
}

interface ExcelCell {
  x: number
  text: string
}

function splitLineCells(line: PdfLine): ExcelCell[] {
  const cells: ExcelCell[] = []
  let group: PdfTextItem[] = []
  const flush = () => {
    if (!group.length) return
    const text = joinItems(group)
    if (text) cells.push({ x: group[0].x, text })
    group = []
  }
  for (const item of line.items) {
    if (!group.length) {
      group = [item]
      continue
    }
    const prev = group[group.length - 1]
    const gap = item.x - (prev.x + prev.width)
    const tolerance = Math.max(6, Math.min(prev.fontSize, item.fontSize) * 0.9)
    if (gap > tolerance) {
      flush()
      group = [item]
    } else {
      group.push(item)
    }
  }
  flush()
  return cells
}

function buildPageRows(page: PdfPageAnalysis): string[][] {
  const rows = page.lines.map((line) => splitLineCells(line)).filter((cells) => cells.length)
  if (!rows.length) return []
  const starts = rows.flatMap((cells) => cells.map((cell) => Math.round(cell.x))).sort((a, b) => a - b)
  const clusters: number[] = []
  for (const start of starts) {
    const last = clusters[clusters.length - 1]
    if (last === undefined || start - last > 12) clusters.push(start)
  }
  const matrix: string[][] = []
  for (const cells of rows) {
    const row = new Array<string>(clusters.length).fill('')
    for (const cell of cells) {
      let best = 0
      let distance = Number.POSITIVE_INFINITY
      for (let i = 0; i < clusters.length; i++) {
        const current = Math.abs(clusters[i] - cell.x)
        if (current < distance) {
          distance = current
          best = i
        }
      }
      row[best] = row[best] ? `${row[best]} ${cell.text}` : cell.text
    }
    if (row.some((value) => value)) matrix.push(row)
  }
  return matrix
}

function uniqueSheetName(name: string, used: Set<string>): string {
  let base = name.replace(/[\\/:*?[\]]+/g, '_').trim() || 'Sheet'
  base = base.slice(0, 31)
  let candidate = base
  let index = 2
  while (used.has(candidate)) {
    const suffix = ` (${index++})`
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`
  }
  used.add(candidate)
  return candidate
}

export interface PdfToExcelOptions {
  mergeSheets?: boolean
}

export async function pdfToExcel(
  file: Blob,
  options: PdfToExcelOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const analysis = await analyzePdf(file, onProgress)
  assertText(analysis)
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()
  const used = new Set<string>()
  const merged: string[][] = []
  for (let index = 0; index < analysis.pages.length; index++) {
    const rows = buildPageRows(analysis.pages[index])
    if (!rows.length) continue
    if (options.mergeSheets) {
      if (merged.length) merged.push([])
      merged.push(...rows)
      continue
    }
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    const widths: number[] = []
    for (const row of rows) {
      row.forEach((value, column) => {
        const length = value.replace(/[⺀-鿿]/g, 'aa').length
        widths[column] = Math.min(60, Math.max(widths[column] ?? 8, length + 2))
      })
    }
    sheet['!cols'] = widths.map((width) => ({ wch: width }))
    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      uniqueSheetName(`第${index + 1}页`, used),
    )
  }
  if (options.mergeSheets) {
    if (!merged.length) throw new ConvertError('no-text')
    const sheet = XLSX.utils.aoa_to_sheet(merged)
    sheet['!cols'] = (merged[0] ?? []).map((_, column) => {
      const length = Math.max(...merged.map((row) => (row[column] ?? '').length), 8)
      return { wch: Math.min(60, length + 2) }
    })
    XLSX.utils.book_append_sheet(workbook, sheet, 'PDF 文本')
  }
  if (!workbook.SheetNames.length) throw new ConvertError('no-text')
  const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
  return {
    blob: bytesToBlob(
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}-表格.xlsx`,
  }
}

export interface PdfToPptOptions {
  quality?: 'standard' | 'high'
}

export async function pdfToPpt(
  file: Blob,
  options: PdfToPptOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const { doc } = await openPdf(file)
  try {
    if (!doc.numPages) throw new ConvertError('empty')
    const PptxGenJS = (await import('pptxgenjs')).default
    const pptx = new PptxGenJS()
    const targetWidth = options.quality === 'high' ? 1920 : 1280
    const first = await doc.getPage(1)
    const firstViewport = first.getViewport({ scale: 1 })
    first.cleanup()
    let slideWidth = firstViewport.width / 72
    let slideHeight = firstViewport.height / 72
    const maxInches = 56
    const cap = Math.min(1, maxInches / Math.max(slideWidth, slideHeight))
    slideWidth *= cap
    slideHeight *= cap
    pptx.defineLayout({ name: 'PDF_PAGE', width: slideWidth, height: slideHeight })
    pptx.layout = 'PDF_PAGE'
    for (let index = 0; index < doc.numPages; index++) {
      const page = await doc.getPage(index + 1)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(targetWidth / base.width, 4)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new ConvertError('invalid-file')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      const data = canvas.toDataURL('image/jpeg', 0.9)
      const imageWidth = (base.width / 72) * cap
      const imageHeight = (base.height / 72) * cap
      const fit = Math.min(slideWidth / imageWidth, slideHeight / imageHeight)
      const width = imageWidth * fit
      const height = imageHeight * fit
      const slide = pptx.addSlide()
      slide.background = { color: 'FFFFFF' }
      slide.addImage({
        data,
        x: (slideWidth - width) / 2,
        y: (slideHeight - height) / 2,
        w: width,
        h: height,
      })
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
      onProgress?.((index + 1) / doc.numPages)
    }
    const output = await pptx.write({ outputType: 'blob' })
    const blob =
      output instanceof Blob
        ? output
        : new Blob([output as BlobPart], {
            type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          })
    return {
      blob,
      fileName: `${safeBase(file instanceof File ? file.name : '文档')}-演示文稿.pptx`,
    }
  } finally {
    await doc.destroy()
  }
}

export interface PdfToImageOptions {
  format?: 'png' | 'jpeg'
  dpi?: number
  range?: string
}

export async function pdfToImages(
  file: Blob,
  options: PdfToImageOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const format = options.format ?? 'png'
  const dpi = Math.max(36, Math.min(600, options.dpi ?? 150))
  const { doc } = await openPdf(file)
  try {
    if (!doc.numPages) throw new ConvertError('empty')
    const indices =
      options.range && options.range.trim()
        ? parsePageRanges(options.range, doc.numPages)
        : Array.from({ length: doc.numPages }, (_, index) => index)
    if (!indices.length) throw new ConvertError('empty')
    const base = safeBase(file instanceof File ? file.name : '文档')
    const results: { name: string; blob: Blob }[] = []
    for (let i = 0; i < indices.length; i++) {
      const pageIndex = indices[i]
      const page = await doc.getPage(pageIndex + 1)
      let viewport = page.getViewport({ scale: dpi / 72 })
      const maxSide = 8192
      const side = Math.max(viewport.width, viewport.height)
      if (side > maxSide) viewport = page.getViewport({ scale: (dpi / 72) * (maxSide / side) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new ConvertError('invalid-file')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      const blob = await canvasToBlob(
        canvas,
        format === 'jpeg' ? 'image/jpeg' : 'image/png',
        format === 'jpeg' ? 0.92 : undefined,
      )
      results.push({
        name: `${base}-第${pageIndex + 1}页.${format === 'jpeg' ? 'jpg' : 'png'}`,
        blob,
      })
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
      onProgress?.((i + 1) / indices.length)
    }
    if (results.length === 1) {
      return { blob: results[0].blob, fileName: results[0].name }
    }
    return zipOutputs(results, `${base}-图片.zip`)
  } finally {
    await doc.destroy()
  }
}

export interface PdfFormatOptions {
  version?: string
  linearize?: boolean
}

export async function convertPdfFormat(
  file: Blob,
  options: PdfFormatOptions = {},
): Promise<ConvertOutput> {
  const version = options.version ?? '1.7'
  const bytes = new Uint8Array(await file.arrayBuffer())
  const args = [`--force-version=${version}`]
  if (options.linearize) args.push('--linearize')
  args.push('--', 'in.pdf', 'out.pdf')
  const result = await qpdfRun(args, { 'in.pdf': bytes })
  if (result.exitCode !== 0 || !result.files['out.pdf']) {
    throw new Error(result.stderr.trim() || 'PDF 版本转换失败')
  }
  return {
    blob: bytesToBlob(result.files['out.pdf'], 'application/pdf'),
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}-PDF${version}.pdf`,
  }
}
