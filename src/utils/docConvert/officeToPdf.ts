/** Word / Excel / PPT 转 PDF：OOXML 画布渲染 + 自定义表格排版 */
import { getFileExt } from '@/utils/format'
import {
  CanvasPdfBuilder,
  ConvertError,
  readFileText,
  safeBase,
  type ConvertOutput,
  type ProgressFn,
} from './common'

export interface OfficeToPdfOptions {
  quality?: 'standard' | 'high'
}

async function assertZip(file: Blob): Promise<ArrayBuffer> {
  const buffer = await file.arrayBuffer()
  const head = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    if (head[0] === 0xd0 && head[1] === 0xcf) throw new ConvertError('legacy-format')
    throw new ConvertError('invalid-file')
  }
  return buffer
}

export async function wordToPdf(
  file: Blob,
  options: OfficeToPdfOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const buffer = await assertZip(file)
  const { DocxDocument } = await import('@silurus/ooxml/docx')
  const doc = await DocxDocument.load(buffer)
  try {
    await doc.waitUntilLayoutComplete()
    const pages = doc.pageCount
    if (!pages) throw new ConvertError('empty')
    const width = options.quality === 'high' ? 2200 : 1600
    const builder = new CanvasPdfBuilder()
    for (let index = 0; index < pages; index++) {
      const size = doc.pageSize(index)
      const canvas = document.createElement('canvas')
      await doc.renderPage(canvas, index, { width })
      if (!canvas.width || !canvas.height) throw new ConvertError('invalid-file')
      await builder.addPage(canvas, size.widthPt, size.heightPt)
      canvas.width = 0
      canvas.height = 0
      onProgress?.((index + 1) / pages)
    }
    const bytes = await builder.save()
    return {
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      fileName: `${safeBase(file instanceof File ? file.name : '文档')}.pdf`,
    }
  } finally {
    doc.destroy()
  }
}

export async function pptToPdf(
  file: Blob,
  options: OfficeToPdfOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const buffer = await assertZip(file)
  const { PptxPresentation } = await import('@silurus/ooxml/pptx')
  const presentation = await PptxPresentation.load(buffer)
  try {
    await presentation.waitUntilLayoutComplete()
    const slides = presentation.slideCount
    if (!slides) throw new ConvertError('empty')
    const widthPt = presentation.slideWidth / 12700
    const heightPt = presentation.slideHeight / 12700
    if (!(widthPt > 0) || !(heightPt > 0)) throw new ConvertError('invalid-file')
    const width = options.quality === 'high' ? 2400 : 1600
    const builder = new CanvasPdfBuilder()
    for (let index = 0; index < slides; index++) {
      const canvas = document.createElement('canvas')
      await presentation.renderSlide(canvas, index, { width })
      if (!canvas.width || !canvas.height) throw new ConvertError('invalid-file')
      await builder.addPage(canvas, widthPt, heightPt)
      canvas.width = 0
      canvas.height = 0
      onProgress?.((index + 1) / slides)
    }
    const bytes = await builder.save()
    return {
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      fileName: `${safeBase(file instanceof File ? file.name : '文档')}.pdf`,
    }
  } finally {
    presentation.destroy()
  }
}

/* ------------------------------- Excel 转 PDF ------------------------------- */

interface RenderCell {
  text: string
  bold: boolean
  italic: boolean
  fontSize: number
  color?: string
  fill?: string
  align: 'left' | 'center' | 'right'
  valign: 'top' | 'middle' | 'bottom'
  wrap: boolean
  borderTop?: string
  borderRight?: string
  borderBottom?: string
  borderLeft?: string
  rowSpan: number
  colSpan: number
}

interface SheetModel {
  name: string
  /** 列宽，单位 pt */
  columns: number[]
  /** null 表示被合并单元格覆盖 */
  rows: (RenderCell | null)[][]
  /** 行高，单位 pt；0 表示自动 */
  heights: number[]
}

export interface ExcelToPdfOptions {
  pageSize?: 'a4' | 'letter'
  orientation?: 'auto' | 'portrait' | 'landscape'
  headerRows?: number
  gridlines?: boolean
  quality?: 'standard' | 'high'
}

const PAGE_SIZES: Record<'a4' | 'letter', [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

const MARGIN = 34
const MAX_ROWS = 20000
const MAX_COLUMNS = 200
const MAX_PAGES = 1200

function argbToCss(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  const argb = (value as { argb?: unknown }).argb
  if (typeof argb === 'string' && /^[0-9a-f]{6,8}$/i.test(argb)) return `#${argb.slice(-6)}`
  return undefined
}

function columnToNumber(letters: string): number {
  let result = 0
  for (const char of letters.toUpperCase()) result = result * 26 + char.charCodeAt(0) - 64
  return result
}

function parseRange(range: string): { row1: number; column1: number; row2: number; column2: number } | null {
  const match = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(range)
  if (!match) return null
  return {
    row1: Number(match[2]),
    column1: columnToNumber(match[1]),
    row2: Number(match[4]),
    column2: columnToNumber(match[3]),
  }
}

function columnWidthToPt(width: number | undefined): number {
  const chars = width && width > 0 ? width : 8.43
  return Math.max(24, chars * 7 + 5) * 0.75
}

function alignmentOf(value: unknown): 'left' | 'center' | 'right' {
  if (value === 'center' || value === 'centerContinuous' || value === 'distributed') return 'center'
  if (value === 'right') return 'right'
  return 'left'
}

function verticalOf(value: unknown): 'top' | 'middle' | 'bottom' {
  if (value === 'middle') return 'middle'
  if (value === 'bottom') return 'bottom'
  return 'top'
}

async function loadExcelJsSheet(file: Blob): Promise<SheetModel[]> {
  const mod = await import('exceljs')
  const ExcelJS = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const models: SheetModel[] = []
  for (const worksheet of workbook.worksheets) {
    if (worksheet.rowCount > MAX_ROWS || worksheet.columnCount > MAX_COLUMNS) {
      throw new ConvertError('too-large')
    }
    const merges = (worksheet.model as { merges?: string[] }).merges ?? []
    const mergeByStart = new Map<
      string,
      { rowSpan: number; colSpan: number }
    >()
    const covered = new Set<string>()
    for (const range of merges) {
      const parsed = parseRange(range)
      if (!parsed) continue
      const rowSpan = parsed.row2 - parsed.row1 + 1
      const colSpan = parsed.column2 - parsed.column1 + 1
      mergeByStart.set(`${parsed.row1}:${parsed.column1}`, { rowSpan, colSpan })
      for (let row = parsed.row1; row <= parsed.row2; row++) {
        for (let column = parsed.column1; column <= parsed.column2; column++) {
          if (row !== parsed.row1 || column !== parsed.column1) covered.add(`${row}:${column}`)
        }
      }
    }
    const columns: number[] = []
    for (let column = 1; column <= Math.max(1, worksheet.columnCount); column++) {
      const info = worksheet.getColumn(column)
      columns.push(info.hidden ? 0 : columnWidthToPt(info.width))
    }
    const rows: (RenderCell | null)[][] = []
    const heights: number[] = []
    for (let rowIndex = 1; rowIndex <= Math.max(1, worksheet.rowCount); rowIndex++) {
      const row = worksheet.getRow(rowIndex)
      heights.push(row.hidden ? -1 : row.height ?? 0)
      const cells: (RenderCell | null)[] = []
      for (let column = 1; column <= columns.length; column++) {
        if (columns[column - 1] === 0 || covered.has(`${rowIndex}:${column}`)) {
          cells.push(null)
          continue
        }
        const cell = row.getCell(column)
        const border = cell.border
        const merge = mergeByStart.get(`${rowIndex}:${column}`)
        const fill = cell.fill as
          | { type?: string; fgColor?: unknown; stops?: { color?: unknown }[] }
          | undefined
        const fillColor =
          fill?.type === 'pattern'
            ? argbToCss(fill.fgColor)
            : fill?.type === 'gradient'
              ? argbToCss(fill.stops?.[0]?.color)
              : undefined
        const value: RenderCell = {
          text: cell.text ?? '',
          bold: Boolean(cell.font?.bold),
          italic: Boolean(cell.font?.italic),
          fontSize: cell.font?.size && cell.font.size > 0 ? cell.font.size : 11,
          color: argbToCss(cell.font?.color),
          fill: fillColor,
          align: alignmentOf(cell.alignment?.horizontal),
          valign: verticalOf(cell.alignment?.vertical),
          wrap: Boolean(cell.alignment?.wrapText),
          borderTop: border?.top?.style ? argbToCss(border.top.color) ?? '#9ca3af' : undefined,
          borderRight: border?.right?.style ? argbToCss(border.right.color) ?? '#9ca3af' : undefined,
          borderBottom: border?.bottom?.style
            ? argbToCss(border.bottom.color) ?? '#9ca3af'
            : undefined,
          borderLeft: border?.left?.style ? argbToCss(border.left.color) ?? '#9ca3af' : undefined,
          rowSpan: merge?.rowSpan ?? 1,
          colSpan: merge?.colSpan ?? 1,
        }
        cells.push(value)
      }
      rows.push(cells)
    }
    models.push({ name: worksheet.name, columns, rows, heights })
  }
  return models
}

async function loadSheetJsSheets(file: Blob): Promise<SheetModel[]> {
  const XLSX = await import('xlsx')
  const ext = file instanceof File ? getFileExt(file.name) : ''
  const workbook =
    ext === 'csv'
      ? XLSX.read(await readFileText(file), { type: 'string' })
      : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  const models: SheetModel[] = []
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: true,
    })
    if (rows.length > MAX_ROWS) throw new ConvertError('too-large')
    const widthCount = Math.max(
      1,
      ...rows.map((row) => row.length),
      sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']).e.c + 1 : 1,
    )
    if (widthCount > MAX_COLUMNS) throw new ConvertError('too-large')
    const columns: number[] = []
    for (let column = 0; column < widthCount; column++) {
      const info = sheet['!cols']?.[column]
      if (info?.hidden) {
        columns.push(0)
        continue
      }
      const chars = info?.wch ?? (info?.wpx ? info.wpx / 7 : undefined)
      columns.push(columnWidthToPt(chars))
    }
    const heights: number[] = []
    const matrix: (RenderCell | null)[][] = rows.map((row, rowIndex) => {
      const info = sheet['!rows']?.[rowIndex]
      heights.push(info?.hidden ? -1 : info?.hpt ?? 0)
      return Array.from({ length: widthCount }, (_, column) => {
        const text = row[column] === undefined || row[column] === null ? '' : String(row[column])
        return {
          text,
          bold: false,
          italic: false,
          fontSize: 11,
          align: 'left' as const,
          valign: 'bottom' as const,
          wrap: false,
          rowSpan: 1,
          colSpan: 1,
        }
      })
    })
    for (const merge of sheet['!merges'] ?? []) {
      const target = matrix[merge.s.r]?.[merge.s.c]
      if (!target) continue
      target.rowSpan = merge.e.r - merge.s.r + 1
      target.colSpan = merge.e.c - merge.s.c + 1
      for (let row = merge.s.r; row <= merge.e.r; row++) {
        for (let column = merge.s.c; column <= merge.e.c; column++) {
          if (row !== merge.s.r || column !== merge.s.c) {
            if (matrix[row]) matrix[row][column] = null
          }
        }
      }
    }
    models.push({ name, columns, rows: matrix, heights })
  }
  return models
}

async function loadSheetModels(file: Blob): Promise<SheetModel[]> {
  const ext = file instanceof File ? getFileExt(file.name) : ''
  if (ext === 'xls' || ext === 'csv') return loadSheetJsSheets(file)
  return loadExcelJsSheet(file)
}

function fontOf(cell: RenderCell): string {
  const style = `${cell.italic ? 'italic ' : ''}${cell.bold ? '600 ' : ''}`
  return `${style}${cell.fontSize}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    if (!paragraph) {
      lines.push('')
      continue
    }
    let line = ''
    for (const char of paragraph) {
      const next = line + char
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line)
        line = char === ' ' ? '' : char
      } else {
        line = next
      }
    }
    lines.push(line)
  }
  return lines.length ? lines : ['']
}

interface RowLayout {
  index: number
  height: number
  cells: { cell: RenderCell; column: number; colSpan: number; width: number }[]
}

function measureRow(
  ctx: CanvasRenderingContext2D,
  model: SheetModel,
  rowIndex: number,
  columnStart: number,
  columnEnd: number,
): RowLayout {
  const raw = model.rows[rowIndex] ?? []
  const layout: RowLayout = { index: rowIndex, height: 0, cells: [] }
  const stored = model.heights[rowIndex] ?? 0
  if (stored < 0) return layout
  let required = 0
  for (let column = columnStart; column < columnEnd; column++) {
    const cell = raw[column]
    if (!cell) continue
    let width = 0
    const span = Math.max(1, cell.colSpan)
    for (let offset = 0; offset < span && column + offset < columnEnd; offset++) {
      width += model.columns[column + offset] ?? 0
    }
    layout.cells.push({ cell, column, colSpan: span, width })
    ctx.font = fontOf(cell)
    if (!cell.text) continue
    const lines = cell.wrap
      ? wrapText(ctx, cell.text, Math.max(4, width - 8))
      : [cell.text]
    if (!cell.wrap && ctx.measureText(cell.text).width > width - 8) {
      const linesNeeded = Math.ceil(ctx.measureText(cell.text).width / Math.max(4, width - 8))
      required = Math.max(required, linesNeeded * cell.fontSize * 1.32 + 4)
    } else {
      required = Math.max(required, lines.length * cell.fontSize * 1.32 + 4)
    }
  }
  layout.height = Math.max(12, stored || 0, required)
  return layout
}

function renderRow(
  ctx: CanvasRenderingContext2D,
  layout: RowLayout,
  y: number,
  columnStart: number,
  columnEnd: number,
  model: SheetModel,
  gridlines: boolean,
): void {
  const xOf = (column: number) => {
    let x = MARGIN
    for (let index = columnStart; index < column; index++) x += model.columns[index] ?? 0
    return x
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(MARGIN, y, columnEnd > columnStart ? xOf(columnEnd) - MARGIN : 0, layout.height)
  ctx.clip()
  for (const entry of layout.cells) {
    const { cell } = entry
    const x = xOf(entry.column)
    let width = 0
    for (let offset = 0; offset < entry.colSpan && entry.column + offset < columnEnd; offset++) {
      width += model.columns[entry.column + offset] ?? 0
    }
    const height = layout.height
    if (cell.fill) {
      ctx.fillStyle = cell.fill
      ctx.fillRect(x, y, width, height)
    }
    if (gridlines) {
      ctx.strokeStyle = '#e5e7eb'
      ctx.lineWidth = 0.5
      ctx.strokeRect(x + 0.25, y + 0.25, Math.max(0, width - 0.5), Math.max(0, height - 0.5))
    }
    if (cell.borderTop || cell.borderBottom || cell.borderLeft || cell.borderRight) {
      ctx.lineWidth = 0.8
      const draw = (color: string, x1: number, y1: number, x2: number, y2: number) => {
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      }
      if (cell.borderTop) draw(cell.borderTop, x, y, x + width, y)
      if (cell.borderBottom) draw(cell.borderBottom, x, y + height, x + width, y + height)
      if (cell.borderLeft) draw(cell.borderLeft, x, y, x, y + height)
      if (cell.borderRight) draw(cell.borderRight, x + width, y, x + width, y + height)
    }
    if (!cell.text) continue
    ctx.font = fontOf(cell)
    ctx.fillStyle = cell.color ?? '#111827'
    ctx.textBaseline = 'top'
    const maxWidth = Math.max(4, width - 8)
    const lines = cell.wrap ? wrapText(ctx, cell.text, maxWidth) : [cell.text]
    const lineHeight = cell.fontSize * 1.32
    const total = lines.length * lineHeight
    let textY = y + 2
    if (cell.valign === 'middle') textY = y + Math.max(2, (height - total) / 2)
    else if (cell.valign === 'bottom') textY = y + Math.max(2, height - total - 2)
    for (const line of lines) {
      if (textY > y + height) break
      let textX = x + 4
      if (cell.align === 'center') textX = x + Math.max(4, (width - ctx.measureText(line).width) / 2)
      else if (cell.align === 'right') textX = x + width - 4 - ctx.measureText(line).width
      ctx.fillText(line, textX, textY)
      textY += lineHeight
    }
  }
  ctx.restore()
}

/** 把每个工作表的列按页面宽度分组，超宽表格横向分页 */
function groupColumns(model: SheetModel, contentWidth: number): { start: number; end: number }[] {
  const groups: { start: number; end: number }[] = []
  let start = 0
  let width = 0
  for (let column = 0; column < model.columns.length; column++) {
    const columnWidth = model.columns[column] ?? 0
    if (columnWidth === 0) continue
    if (width > 0 && width + columnWidth > contentWidth) {
      groups.push({ start, end: column })
      start = column
      width = 0
    }
    width += columnWidth
  }
  if (start < model.columns.length) groups.push({ start, end: model.columns.length })
  return groups.length ? groups : [{ start: 0, end: model.columns.length }]
}

export async function excelToPdf(
  file: Blob,
  options: ExcelToPdfOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  let models = await loadSheetModels(file)
  models = models.filter((model) =>
    model.rows.some((row) => row?.some((cell) => cell && (cell.text || cell.fill))),
  )
  if (!models.length) throw new ConvertError('empty')

  const [portraitWidth, portraitHeight] = PAGE_SIZES[options.pageSize ?? 'a4']
  const totalWidth = Math.max(
    ...models.map((model) => model.columns.reduce((sum, width) => sum + width, 0)),
  )
  const orientation =
    options.orientation === 'landscape' ||
    (options.orientation !== 'portrait' && totalWidth > portraitWidth - MARGIN * 2)
      ? 'landscape'
      : 'portrait'
  const pageWidth = orientation === 'landscape' ? portraitHeight : portraitWidth
  const pageHeight = orientation === 'landscape' ? portraitWidth : portraitHeight
  const contentWidth = pageWidth - MARGIN * 2
  const contentTop = MARGIN + 14
  const contentBottom = pageHeight - MARGIN - 4
  const headerRowCount = Math.max(0, Math.floor(options.headerRows ?? 1))
  const gridlines = options.gridlines !== false
  const resolution = options.quality === 'high' ? 2.5 : 2
  const builder = new CanvasPdfBuilder()
  const totalRows = models.reduce((sum, model) => sum + model.rows.length, 0)
  let renderedRows = 0
  let pageCount = 0

  for (const model of models) {
    const groups = groupColumns(model, contentWidth)
    const measureCtx = document.createElement('canvas').getContext('2d')
    if (!measureCtx) throw new ConvertError('invalid-file')
    const headerEnd = Math.min(headerRowCount, model.rows.length)
    for (const group of groups) {
      const headerLayouts: RowLayout[] = []
      for (let index = 0; index < headerEnd; index++) {
        const layout = measureRow(measureCtx, model, index, group.start, group.end)
        if (layout.height > 0) headerLayouts.push(layout)
      }
      const headerHeight = headerLayouts.reduce((sum, layout) => sum + layout.height, 0)
      const availableHeight = contentBottom - contentTop - headerHeight
      let rowIndex = headerEnd
      while (rowIndex < model.rows.length) {
        const layouts: RowLayout[] = []
        let cursor = rowIndex
        let used = 0
        while (cursor < model.rows.length) {
          const layout = measureRow(measureCtx, model, cursor, group.start, group.end)
          if (layout.height <= 0) {
            cursor++
            continue
          }
          if (used + layout.height > availableHeight && layouts.length) break
          layouts.push(layout)
          used += layout.height
          cursor++
          if (used >= availableHeight) break
        }
        if (!layouts.length) break
        if (++pageCount > MAX_PAGES) throw new ConvertError('too-large')

        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(pageWidth * resolution)
        canvas.height = Math.ceil(pageHeight * resolution)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new ConvertError('invalid-file')
        ctx.scale(resolution, resolution)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, pageWidth, pageHeight)
        ctx.fillStyle = '#6b7280'
        ctx.font = '9px "Microsoft YaHei", Arial, sans-serif'
        ctx.textBaseline = 'top'
        const groupLabel =
          groups.length > 1 ? `${model.name}（${groups.indexOf(group) + 1}/${groups.length}）` : model.name
        ctx.fillText(groupLabel, MARGIN, MARGIN - 8)

        let y = contentTop
        for (const layout of headerLayouts) {
          renderRow(ctx, layout, y, group.start, group.end, model, gridlines)
          y += layout.height
        }
        for (const layout of layouts) {
          renderRow(ctx, layout, y, group.start, group.end, model, gridlines)
          y += layout.height
        }
        rowIndex = cursor
        renderedRows += layouts.length
        ctx.fillStyle = '#9ca3af'
        ctx.font = '8px "Microsoft YaHei", Arial, sans-serif'
        const label = `${pageCount}`
        ctx.fillText(label, pageWidth / 2 - ctx.measureText(label).width / 2, pageHeight - MARGIN + 10)
        await builder.addPage(canvas, pageWidth, pageHeight)
        canvas.width = 0
        canvas.height = 0
        onProgress?.(Math.min(1, renderedRows / Math.max(1, totalRows)))
      }
    }
  }

  const bytes = await builder.save()
  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.pdf`,
  }
}
