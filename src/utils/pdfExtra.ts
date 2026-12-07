/** PDF 页码、裁剪、表单、盖章、对比、修复与拼版，基于 pdf-lib 与 qpdf */
import { diffChars, diffWords } from 'diff'
import type { PDFDocument, PDFImage } from 'pdf-lib'
import { qpdfCheck, qpdfRun } from './qpdf'

export type PdfStampPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export type PdfPageNumberPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export type PdfFormFieldType = 'text' | 'checkbox' | 'dropdown' | 'radio' | 'optionList'

export interface PdfFormFieldState {
  name: string
  type: PdfFormFieldType
  value: string | boolean
  options: string[]
}

export interface PdfPageNumberOptions {
  position: PdfPageNumberPosition
  start: number
  fontSize: number
  /** 距页面边缘的距离（pt） */
  margin: number
}

export interface PdfCropMargins {
  top: number
  right: number
  bottom: number
  left: number
}

export interface PdfStampOptions {
  position: PdfStampPosition
  /** 图片宽度占页面宽度的百分比 */
  widthPercent: number
  opacity: number
  margin: number
}

const MM_TO_PT = 72 / 25.4

async function loadPdf(file: Blob): Promise<PDFDocument> {
  const { PDFDocument } = await import('pdf-lib')
  return PDFDocument.load(new Uint8Array(await file.arrayBuffer()), {
    updateMetadata: false,
  })
}

async function savePdf(doc: PDFDocument): Promise<Blob> {
  const bytes = await doc.save({ useObjectStreams: true })
  return new Blob([bytes], { type: 'application/pdf' })
}

export async function addPdfPageNumbers(
  file: Blob,
  options: PdfPageNumberOptions,
): Promise<Blob> {
  const { StandardFonts, rgb } = await import('pdf-lib')
  const doc = await loadPdf(file)
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pages = doc.getPages()
  pages.forEach((page, index) => {
    const { width, height } = page.getSize()
    const text = String(options.start + index)
    const textWidth = font.widthOfTextAtSize(text, options.fontSize)
    const left = options.position.endsWith('left')
    const center = options.position.endsWith('center')
    const top = options.position.startsWith('top')
    const x = left
      ? options.margin
      : center
        ? (width - textWidth) / 2
        : width - options.margin - textWidth
    const y = top ? height - options.margin - options.fontSize : options.margin
    page.drawText(text, {
      x,
      y,
      size: options.fontSize,
      font,
      color: rgb(0.2, 0.2, 0.2),
    })
  })
  return savePdf(doc)
}

export async function cropPdfPages(file: Blob, margins: PdfCropMargins): Promise<Blob> {
  const doc = await loadPdf(file)
  const left = margins.left * MM_TO_PT
  const right = margins.right * MM_TO_PT
  const top = margins.top * MM_TO_PT
  const bottom = margins.bottom * MM_TO_PT
  for (const page of doc.getPages()) {
    const box = page.getCropBox()
    const width = box.width - left - right
    const height = box.height - top - bottom
    if (width <= 0 || height <= 0) throw new Error('CROP_TOO_LARGE')
    page.setCropBox(box.x + left, box.y + bottom, width, height)
  }
  return savePdf(doc)
}

export async function readPdfFormFields(file: Blob): Promise<PdfFormFieldState[]> {
  const {
    PDFCheckBox,
    PDFDropdown,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
  } = await import('pdf-lib')
  const doc = await loadPdf(file)
  const form = doc.getForm()
  const fields: PdfFormFieldState[] = []
  for (const field of form.getFields()) {
    const name = field.getName()
    if (field instanceof PDFTextField) {
      fields.push({ name, type: 'text', value: field.getText() ?? '', options: [] })
    } else if (field instanceof PDFCheckBox) {
      fields.push({ name, type: 'checkbox', value: field.isChecked(), options: [] })
    } else if (field instanceof PDFDropdown) {
      fields.push({
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      })
    } else if (field instanceof PDFRadioGroup) {
      fields.push({
        name,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      })
    } else if (field instanceof PDFOptionList) {
      fields.push({
        name,
        type: 'optionList',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      })
    }
  }
  return fields
}

export async function fillPdfForm(
  file: Blob,
  values: PdfFormFieldState[],
  flatten: boolean,
): Promise<Blob> {
  const {
    PDFCheckBox,
    PDFDropdown,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
  } = await import('pdf-lib')
  const doc = await loadPdf(file)
  const form = doc.getForm()
  const valueMap = new Map(values.map((field) => [field.name, field]))
  for (const field of form.getFields()) {
    const state = valueMap.get(field.getName())
    if (!state) continue
    if (field instanceof PDFTextField && typeof state.value === 'string') {
      field.setText(state.value)
    } else if (field instanceof PDFCheckBox && typeof state.value === 'boolean') {
      if (state.value) field.check()
      else field.uncheck()
    } else if (
      field instanceof PDFDropdown ||
      field instanceof PDFRadioGroup ||
      field instanceof PDFOptionList
    ) {
      const value = typeof state.value === 'string' ? state.value : ''
      if (!value) {
        field.clear()
      } else if (field instanceof PDFDropdown) {
        field.select(value)
      } else if (field instanceof PDFRadioGroup) {
        field.select(value)
      } else {
        field.select([value])
      }
    }
  }
  if (flatten) form.flatten()
  return savePdf(doc)
}

function stampPosition(
  position: PdfStampPosition,
  pageWidth: number,
  pageHeight: number,
  imageWidth: number,
  imageHeight: number,
  margin: number,
): { x: number; y: number } {
  const left = position.endsWith('left')
  const center = position.endsWith('center')
  const top = position.startsWith('top')
  const middle = position.startsWith('middle')
  const x = left
    ? margin
    : center
      ? (pageWidth - imageWidth) / 2
      : pageWidth - margin - imageWidth
  const y = top
    ? pageHeight - margin - imageHeight
    : middle
      ? (pageHeight - imageHeight) / 2
      : margin
  return { x, y }
}

async function embedStampImage(
  doc: PDFDocument,
  file: Blob,
): Promise<PDFImage> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = file.type.toLowerCase()
  const name = file instanceof File ? file.name.toLowerCase() : ''
  if (type.includes('png') || name.endsWith('.png')) return doc.embedPng(bytes)
  if (type.includes('jpeg') || type.includes('jpg') || /\.jpe?g$/.test(name)) {
    return doc.embedJpg(bytes)
  }
  throw new Error('UNSUPPORTED_STAMP')
}

export async function stampPdfPages(
  file: Blob,
  stamp: Blob,
  options: PdfStampOptions,
): Promise<Blob> {
  const doc = await loadPdf(file)
  const image = await embedStampImage(doc, stamp)
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize()
    const imageWidth = (width * options.widthPercent) / 100
    const imageHeight = (image.height / image.width) * imageWidth
    const { x, y } = stampPosition(
      options.position,
      width,
      height,
      imageWidth,
      imageHeight,
      options.margin,
    )
    page.drawImage(image, {
      x,
      y,
      width: imageWidth,
      height: imageHeight,
      opacity: options.opacity,
    })
  }
  return savePdf(doc)
}

/* ---------- 文本对比 ---------- */

export interface PdfDiffPart {
  value: string
  added: boolean
  removed: boolean
}

export interface PdfPageDiff {
  page: number
  /** 右侧文件缺少该页 */
  missingRight: boolean
  /** 左侧文件缺少该页 */
  missingLeft: boolean
  parts: PdfDiffPart[]
}

export interface PdfCompareResult {
  leftPages: number
  rightPages: number
  /** 提取到的文本完全相同 */
  identical: boolean
  diffs: PdfPageDiff[]
  /** 页数或单页文本超出比较上限 */
  truncated: boolean
  /** 两份文件都没有可提取的文本（多为扫描件） */
  emptyText: boolean
}

const MAX_COMPARE_PAGES = 200
const MAX_DIFF_CHARS = 60000
const MAX_DIFF_PARTS = 4000
const CJK_PATTERN = /[㐀-鿿豈-﫿]/

interface PdfTextExtract {
  pages: number
  texts: string[]
  truncated: boolean
}

async function extractPdfText(file: Blob): Promise<PdfTextExtract> {
  const { pdfjs } = await import('./pdfPreview')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const pdf = await pdfjs.getDocument({ data: bytes }).promise
  try {
    const limit = Math.min(pdf.numPages, MAX_COMPARE_PAGES)
    const texts: string[] = []
    for (let index = 1; index <= limit; index += 1) {
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if (!('str' in item)) continue
        text += item.str
        if (item.hasEOL) text += '\n'
      }
      texts.push(
        text
          .replace(/\r/g, '')
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
      )
      page.cleanup()
    }
    return { pages: pdf.numPages, texts, truncated: pdf.numPages > MAX_COMPARE_PAGES }
  } finally {
    void pdf.destroy()
  }
}

function buildDiffParts(left: string, right: string): PdfDiffPart[] {
  // 中文没有词边界，按字符比较更准确；西文按词比较避免噪声
  const useChars = CJK_PATTERN.test(left) || CJK_PATTERN.test(right)
  const changes = useChars ? diffChars(left, right) : diffWords(left, right)
  const parts: PdfDiffPart[] = []
  for (const change of changes) {
    if (!change.value) continue
    const added = change.added === true
    const removed = change.removed === true
    const last = parts[parts.length - 1]
    if (last && last.added === added && last.removed === removed) {
      last.value += change.value
    } else {
      parts.push({ value: change.value, added, removed })
    }
    if (parts.length >= MAX_DIFF_PARTS) break
  }
  return parts
}

export async function comparePdfText(
  leftFile: Blob,
  rightFile: Blob,
  onProgress?: (progress: number) => void,
): Promise<PdfCompareResult> {
  const left = await extractPdfText(leftFile)
  onProgress?.(0.45)
  const right = await extractPdfText(rightFile)
  onProgress?.(0.9)

  const diffs: PdfPageDiff[] = []
  let truncated = left.truncated || right.truncated
  const total = Math.max(left.texts.length, right.texts.length)

  for (let index = 0; index < total; index += 1) {
    const leftText = left.texts[index]
    const rightText = right.texts[index]
    if (leftText === undefined) {
      diffs.push({
        page: index + 1,
        missingRight: false,
        missingLeft: true,
        parts: [{ value: rightText ?? '', added: true, removed: false }],
      })
      continue
    }
    if (rightText === undefined) {
      diffs.push({
        page: index + 1,
        missingRight: true,
        missingLeft: false,
        parts: [{ value: leftText, added: false, removed: true }],
      })
      continue
    }
    if (leftText === rightText) continue
    const leftSlice = leftText.slice(0, MAX_DIFF_CHARS)
    const rightSlice = rightText.slice(0, MAX_DIFF_CHARS)
    if (leftSlice.length < leftText.length || rightSlice.length < rightText.length) {
      truncated = true
    }
    diffs.push({
      page: index + 1,
      missingRight: false,
      missingLeft: false,
      parts: buildDiffParts(leftSlice, rightSlice),
    })
  }

  onProgress?.(1)
  const emptyText = [...left.texts, ...right.texts].every((text) => !text)
  return {
    leftPages: left.pages,
    rightPages: right.pages,
    identical: diffs.length === 0,
    diffs,
    truncated,
    emptyText,
  }
}

/* ---------- 修复 ---------- */

export interface PdfRepairCheck {
  /** qpdf 检查输出的警告，空数组表示未发现问题 */
  warnings: string[]
  /** 能否正常解析文件结构 */
  readable: boolean
}

/** 使用 qpdf --check 检查文件结构损伤 */
export async function checkPdf(file: Blob): Promise<PdfRepairCheck> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  try {
    const result = await qpdfCheck(bytes)
    return { warnings: result.warnings, readable: true }
  } catch {
    return { warnings: [], readable: false }
  }
}

/** 读取并重写 PDF，重建交叉引用表以修复常见结构损坏 */
export async function repairPdf(file: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const result = await qpdfRun(['--object-streams=generate', 'input.pdf', 'output.pdf'], {
    'input.pdf': bytes,
  })
  if (result.exitCode !== 0 && result.exitCode !== 3) {
    throw new Error(result.stderr.trim() || 'REPAIR_FAILED')
  }
  const repaired = result.files['output.pdf']
  if (!repaired?.length) throw new Error('REPAIR_FAILED')
  return new Blob([repaired], { type: 'application/pdf' })
}

/* ---------- 多页拼版 ---------- */

export type PdfNupLayout = '2' | '4' | '6' | '9'
export type PdfNupPageSize = 'a4' | 'letter' | 'source'

export interface PdfNupOptions {
  layout: PdfNupLayout
  pageSize: PdfNupPageSize
  /** 页边距（mm） */
  margin: number
  /** 单元格间距（mm） */
  gap: number
}

const PAPER_SIZES: Record<'a4' | 'letter', [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

const NUP_GRID: Record<PdfNupLayout, { cols: number; rows: number; landscape: boolean }> = {
  '2': { cols: 2, rows: 1, landscape: true },
  '4': { cols: 2, rows: 2, landscape: false },
  '6': { cols: 2, rows: 3, landscape: false },
  '9': { cols: 3, rows: 3, landscape: false },
}

export async function makePdfNup(file: Blob, options: PdfNupOptions): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib')
  const source = await loadPdf(file)
  const sourcePages = source.getPages()
  if (!sourcePages.length) throw new Error('EMPTY_PDF')
  const output = await PDFDocument.create()
  const embedded = await output.embedPages(sourcePages)
  const grid = NUP_GRID[options.layout]

  let sheetWidth: number
  let sheetHeight: number
  if (options.pageSize === 'source') {
    const { width, height } = sourcePages[0].getSize()
    sheetWidth = grid.landscape ? Math.max(width, height) : Math.min(width, height)
    sheetHeight = grid.landscape ? Math.min(width, height) : Math.max(width, height)
  } else {
    const [width, height] = PAPER_SIZES[options.pageSize]
    sheetWidth = grid.landscape ? height : width
    sheetHeight = grid.landscape ? width : height
  }

  const margin = options.margin * MM_TO_PT
  const gap = options.gap * MM_TO_PT
  const cellWidth = (sheetWidth - margin * 2 - gap * (grid.cols - 1)) / grid.cols
  const cellHeight = (sheetHeight - margin * 2 - gap * (grid.rows - 1)) / grid.rows
  const perSheet = grid.cols * grid.rows

  for (let start = 0; start < embedded.length; start += perSheet) {
    const sheet = output.addPage([sheetWidth, sheetHeight])
    for (let offset = 0; offset < perSheet; offset += 1) {
      const page = embedded[start + offset]
      if (!page) break
      const row = Math.floor(offset / grid.cols)
      const col = offset % grid.cols
      const scale = Math.min(cellWidth / page.width, cellHeight / page.height)
      const drawWidth = page.width * scale
      const drawHeight = page.height * scale
      const x = margin + col * (cellWidth + gap) + (cellWidth - drawWidth) / 2
      const cellTop = sheetHeight - margin - row * (cellHeight + gap)
      const y = cellTop - (cellHeight + drawHeight) / 2
      sheet.drawPage(page, { x, y, width: drawWidth, height: drawHeight })
    }
  }
  return savePdf(output)
}
