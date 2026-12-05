/** Excel 处理：ExcelJS 读写工作簿，JSZip 打包拆分结果 */
import JSZip from 'jszip'
import { getBaseName } from './format'

export interface ExcelSheetInfo {
  name: string
  rows: number
  columns: number
}

export interface ExcelProbe {
  sheets: ExcelSheetInfo[]
  size: number
}

export interface ExcelResult {
  blob: Blob
  fileName: string
}

export type ExcelSplitMode = 'sheet' | 'rows'

export interface ExcelSplitOptions {
  mode: ExcelSplitMode
  /** 按行数拆分时使用 */
  sheetName?: string
  rowsPerFile?: number
  /** 标题行（1 起），按行数拆分时每份重复 */
  headerRow?: number
}

type ExcelModule = typeof import('exceljs')

async function loadExcel(): Promise<ExcelModule> {
  const mod = await import('exceljs')
  return ((mod as unknown as { default?: ExcelModule }).default ?? mod) as ExcelModule
}

function toUint8(value: ArrayBuffer | Uint8Array): Uint8Array {
  return value instanceof Uint8Array ? value : new Uint8Array(value)
}

function safeBase(name: string): string {
  return getBaseName(name).replace(/[\\/:*?"<>|]+/g, '_').trim() || '表格'
}

function safeSheetName(name: string, used: Set<string>): string {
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

export async function probeExcel(file: Blob): Promise<ExcelProbe> {
  const { Workbook } = await loadExcel()
  const workbook = new Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  return {
    size: file.size,
    sheets: workbook.worksheets.map((sheet) => ({
      name: sheet.name,
      rows: Math.max(0, sheet.rowCount),
      columns: Math.max(0, sheet.columnCount),
    })),
  }
}

/** 合并多个工作簿的所有工作表到一个文件，保留样式、合并单元格和图片 */
export async function mergeExcel(
  files: File[],
  onProgress?: (progress: number) => void,
): Promise<ExcelResult> {
  if (files.length < 2) throw new Error('至少需要两个 Excel 文件')
  const { Workbook } = await loadExcel()
  const output = new Workbook()
  const used = new Set<string>()

  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const source = new Workbook()
    await source.xlsx.load(await file.arrayBuffer())
    for (const sheet of source.worksheets) {
      const name = safeSheetName(sheet.name, used)
      const target = output.addWorksheet(name)
      const model = sheet.model
      model.name = name
      target.model = model
    }
    onProgress?.((i + 1) / files.length)
  }

  const data = await output.xlsx.writeBuffer()
  return {
    blob: new Blob([toUint8(data)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName: '合并表格.xlsx',
  }
}

function copyRow(source: import('exceljs').Row, target: import('exceljs').Row) {
  target.height = source.height
  source.eachCell({ includeEmpty: true }, (cell, col) => {
    const dest = target.getCell(col)
    dest.value = cell.value
    dest.style = cell.style
  })
}

function copyColumns(source: import('exceljs').Worksheet, target: import('exceljs').Worksheet) {
  source.columns.forEach((column, index) => {
    if (!column) return
    const dest = target.getColumn(index + 1)
    if (column.width !== undefined) dest.width = column.width
    if (column.hidden !== undefined) dest.hidden = column.hidden
    if (column.style) dest.style = column.style
  })
}

/** 拆分 Excel：按工作表拆成多个文件，或按行数拆分单个工作表 */
export async function splitExcel(
  file: File,
  options: ExcelSplitOptions,
  onProgress?: (progress: number) => void,
): Promise<ExcelResult> {
  const { Workbook } = await loadExcel()
  const source = new Workbook()
  await source.xlsx.load(await file.arrayBuffer())
  const base = safeBase(file.name)
  const zip = new JSZip()
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

  if (options.mode === 'sheet') {
    const used = new Set<string>()
    for (let i = 0; i < source.worksheets.length; i++) {
      const sheet = source.worksheets[i]
      const output = new Workbook()
      const name = safeSheetName(sheet.name, used)
      const target = output.addWorksheet(name)
      const model = sheet.model
      model.name = name
      target.model = model
      const data = await output.xlsx.writeBuffer()
      zip.file(`${base}-${name}.xlsx`, toUint8(data))
      onProgress?.((i + 1) / source.worksheets.length)
    }
    if (source.worksheets.length === 1) {
      const first = source.worksheets[0]
      const output = new Workbook()
      const target = output.addWorksheet(first.name)
      const model = first.model
      target.model = model
      const data = await output.xlsx.writeBuffer()
      return { blob: new Blob([toUint8(data)], { type: mime }), fileName: `${base}-${first.name}.xlsx` }
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
    return { blob, fileName: `${base}-拆分.zip` }
  }

  const sheetName = options.sheetName ?? source.worksheets[0]?.name
  const sheet = source.worksheets.find((item) => item.name === sheetName)
  if (!sheet) throw new Error('找不到工作表')
  const headerRow = Math.max(1, Math.min(sheet.rowCount || 1, options.headerRow ?? 1))
  const rowsPerFile = Math.max(1, Math.round(options.rowsPerFile ?? 1000))
  const dataStart = headerRow + 1
  const dataEnd = Math.max(headerRow, sheet.rowCount)
  const total = Math.max(0, dataEnd - dataStart + 1)
  if (total === 0) throw new Error('工作表没有可拆分的行')

  const chunks: { start: number; end: number }[] = []
  for (let start = dataStart; start <= dataEnd; start += rowsPerFile) {
    chunks.push({ start, end: Math.min(dataEnd, start + rowsPerFile - 1) })
  }

  if (chunks.length === 1) {
    const output = new Workbook()
    const target = output.addWorksheet(sheet.name)
    const model = sheet.model
    target.model = model
    const data = await output.xlsx.writeBuffer()
    return { blob: new Blob([toUint8(data)], { type: mime }), fileName: `${base}-${sheet.name}.xlsx` }
  }

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]
    const output = new Workbook()
    const target = output.addWorksheet(sheet.name)
    copyColumns(sheet, target)
    copyRow(sheet.getRow(headerRow), target.getRow(1))
    for (let row = chunk.start; row <= chunk.end; row++) {
      copyRow(sheet.getRow(row), target.getRow(row - chunk.start + 2))
    }
    const data = await output.xlsx.writeBuffer()
    zip.file(`${base}-${sheet.name}-${i + 1}.xlsx`, toUint8(data))
    onProgress?.((i + 1) / chunks.length)
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return { blob, fileName: `${base}-拆分.zip` }
}
