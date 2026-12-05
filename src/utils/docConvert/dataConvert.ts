/** 表格与数据文本互转：JSON / CSV / Excel / HTML / Markdown / TXT */
import { getFileExt } from '@/utils/format'
import {
  ConvertError,
  bytesToBlob,
  readFileText,
  safeBase,
  zipOutputs,
  type ConvertOutput,
  type ProgressFn,
} from './common'

type XlsxModule = typeof import('xlsx')

async function loadXlsx(): Promise<XlsxModule> {
  return import('xlsx')
}

async function readWorkbook(file: Blob, XLSX: XlsxModule) {
  const ext = file instanceof File ? getFileExt(file.name) : ''
  const input =
    ext === 'csv'
      ? { data: await readFileText(file), type: 'string' as const }
      : { data: await file.arrayBuffer(), type: 'array' as const }
  try {
    return XLSX.read(input.data, { type: input.type, cellDates: true })
  } catch {
    throw new ConvertError('invalid-file')
  }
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

function textLength(value: string): number {
  return value.replace(/[⺀-鿿＀-￯]/g, 'aa').length
}

function applyAutoWidths(sheet: import('xlsx').WorkSheet, XLSX: XlsxModule): void {
  const ref = sheet['!ref']
  if (!ref) return
  const range = XLSX.utils.decode_range(ref)
  const widths: number[] = []
  for (let row = range.s.r; row <= Math.min(range.e.r, 2000); row++) {
    for (let column = range.s.c; column <= range.e.c; column++) {
      const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })]
      if (!cell || cell.v === undefined || cell.v === null) continue
      const text = String(cell.w ?? cell.v)
      widths[column - range.s.c] = Math.min(
        60,
        Math.max(widths[column - range.s.c] ?? 8, textLength(text) + 2),
      )
    }
  }
  sheet['!cols'] = widths.map((width) => ({ wch: width }))
}

function writeWorkbook(workbook: import('xlsx').WorkBook, XLSX: XlsxModule): Uint8Array {
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'array', compression: true })
}

function excelMime(): string {
  return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}

/* ------------------------------- JSON 转 Excel ------------------------------- */

function looksLikeObjects(value: unknown[]): value is Record<string, unknown>[] {
  return value.length > 0 && value.every((item) => item && typeof item === 'object' && !Array.isArray(item))
}

function looksLikeArrays(value: unknown[]): value is unknown[][] {
  return value.length > 0 && value.every((item) => Array.isArray(item))
}

export async function jsonToExcel(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const text = await readFileText(file)
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ConvertError('invalid-file')
  }
  const XLSX = await loadXlsx()
  const workbook = XLSX.utils.book_new()
  const used = new Set<string>()
  const addArray = (name: string, value: unknown[]) => {
    let sheet: import('xlsx').WorkSheet
    if (looksLikeObjects(value)) {
      sheet = XLSX.utils.json_to_sheet(value as Record<string, unknown>[])
    } else if (looksLikeArrays(value)) {
      sheet = XLSX.utils.aoa_to_sheet(value as unknown[][])
    } else {
      sheet = XLSX.utils.aoa_to_sheet(value.map((item) => [item]))
    }
    applyAutoWidths(sheet, XLSX)
    XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(name, used))
  }
  if (Array.isArray(data)) {
    addArray('数据', data)
  } else if (data && typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>)
    const sheetEntries = entries.filter(([, value]) => Array.isArray(value))
    if (sheetEntries.length && sheetEntries.length === entries.length) {
      for (const [name, value] of sheetEntries) addArray(name, value as unknown[])
    } else {
      addArray('数据', [data])
    }
  } else {
    throw new ConvertError('invalid-file')
  }
  const bytes = writeWorkbook(workbook, XLSX)
  onProgress?.(1)
  return {
    blob: bytesToBlob(bytes, excelMime()),
    fileName: `${safeBase(file instanceof File ? file.name : '数据')}.xlsx`,
  }
}

/* ------------------------------- Excel 转 JSON ------------------------------- */

export async function excelToJson(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  const result: Record<string, unknown> = {}
  for (let index = 0; index < workbook.SheetNames.length; index++) {
    const name = workbook.SheetNames[index]
    const sheet = workbook.Sheets[name]
    result[name] = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: null,
      raw: true,
    })
    onProgress?.((index + 1) / workbook.SheetNames.length)
  }
  const data = workbook.SheetNames.length === 1 ? result[workbook.SheetNames[0]] : result
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(`${JSON.stringify(data, null, 2)}\n`),
      'application/json;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.json`,
  }
}

/* -------------------------------- CSV 转 Excel ------------------------------- */

export async function csvToExcel(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  for (const name of workbook.SheetNames) applyAutoWidths(workbook.Sheets[name], XLSX)
  const bytes = writeWorkbook(workbook, XLSX)
  onProgress?.(1)
  return {
    blob: bytesToBlob(bytes, excelMime()),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.xlsx`,
  }
}

/* -------------------------------- Excel 转 CSV ------------------------------- */

function csvOf(sheet: import('xlsx').WorkSheet, XLSX: XlsxModule): string {
  return XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true })
}

export async function excelToCsv(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  if (!workbook.SheetNames.length) throw new ConvertError('empty')
  const base = safeBase(file instanceof File ? file.name : '表格')
  if (workbook.SheetNames.length === 1) {
    const csv = csvOf(workbook.Sheets[workbook.SheetNames[0]], XLSX)
    onProgress?.(1)
    return {
      blob: bytesToBlob(new TextEncoder().encode(`﻿${csv}`), 'text/csv;charset=utf-8'),
      fileName: `${base}.csv`,
    }
  }
  const files: { name: string; blob: Blob }[] = []
  for (let index = 0; index < workbook.SheetNames.length; index++) {
    const name = workbook.SheetNames[index]
    const csv = csvOf(workbook.Sheets[name], XLSX)
    files.push({
      name: `${base}-${name.replace(/[\\/:*?"<>|]+/g, '_')}.csv`,
      blob: bytesToBlob(new TextEncoder().encode(`﻿${csv}`), 'text/csv;charset=utf-8'),
    })
    onProgress?.((index + 1) / workbook.SheetNames.length)
  }
  return zipOutputs(files, `${base}-CSV.zip`)
}

/* -------------------------------- Excel 转 HTML ------------------------------- */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function excelToHtml(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  if (!workbook.SheetNames.length) throw new ConvertError('empty')
  const sections: string[] = []
  for (let index = 0; index < workbook.SheetNames.length; index++) {
    const name = workbook.SheetNames[index]
    const table = XLSX.utils.sheet_to_html(workbook.Sheets[name], { header: '', footer: '' })
    sections.push(`<section><h2>${escapeHtml(name)}</h2>${table}</section>`)
    onProgress?.((index + 1) / workbook.SheetNames.length)
  }
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${escapeHtml(safeBase(file instanceof File ? file.name : '表格'))}</title>
<style>
body{font-family:"Microsoft YaHei","PingFang SC",Arial,sans-serif;margin:32px;color:#111827;background:#fff}
h2{font-size:18px;margin:28px 0 12px}
section:first-child h2{margin-top:0}
table{border-collapse:collapse;margin-bottom:24px;font-size:13px}
td,th{border:1px solid #d1d5db;padding:5px 9px;text-align:left;white-space:nowrap}
tr:first-child td{background:#f3f4f6;font-weight:600}
</style>
</head>
<body>
${sections.join('\n')}
</body>
</html>`
  return {
    blob: bytesToBlob(new TextEncoder().encode(html), 'text/html;charset=utf-8'),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.html`,
  }
}

/* --------------------------------- Excel 转 TXT -------------------------------- */

export async function excelToTxt(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  if (!workbook.SheetNames.length) throw new ConvertError('empty')
  const multiple = workbook.SheetNames.length > 1
  const sections: string[] = []
  for (let index = 0; index < workbook.SheetNames.length; index++) {
    const name = workbook.SheetNames[index]
    const text = XLSX.utils
      .sheet_to_csv(workbook.Sheets[name], { FS: '\t', blankrows: false, strip: true })
      .replace(/\t+$/gm, '')
    if (text.trim()) sections.push(multiple ? `【${name}】\n${text}` : text)
    onProgress?.((index + 1) / workbook.SheetNames.length)
  }
  if (!sections.length) throw new ConvertError('empty')
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(`${sections.join('\n\n')}\n`),
      'text/plain;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.txt`,
  }
}

/* ------------------------------ Excel 转 Markdown ----------------------------- */

function markdownOf(sheet: import('xlsx').WorkSheet, XLSX: XlsxModule): string {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: true,
  })
  while (rows.length && rows[rows.length - 1].every((value) => String(value ?? '').trim() === '')) {
    rows.pop()
  }
  if (!rows.length) return ''
  const width = Math.max(...rows.map((row) => row.length))
  const cells = rows.map((row) =>
    Array.from({ length: width }, (_, column) =>
      String(row[column] ?? '')
        .replace(/\r?\n/g, '<br>')
        .replace(/\|/g, '\\|')
        .trim(),
    ),
  )
  const header = cells[0]
  const separator = header.map(() => '---')
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${separator.join(' | ')} |`,
    ...cells.slice(1).map((row) => `| ${row.join(' | ')} |`),
  ]
  return lines.join('\n')
}

export async function excelToMarkdown(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  if (!workbook.SheetNames.length) throw new ConvertError('empty')
  const multiple = workbook.SheetNames.length > 1
  const sections: string[] = []
  for (let index = 0; index < workbook.SheetNames.length; index++) {
    const name = workbook.SheetNames[index]
    const table = markdownOf(workbook.Sheets[name], XLSX)
    if (table) sections.push(multiple ? `## ${name}\n\n${table}` : table)
    onProgress?.((index + 1) / workbook.SheetNames.length)
  }
  if (!sections.length) throw new ConvertError('empty')
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(`${sections.join('\n\n')}\n`),
      'text/markdown;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '表格')}.md`,
  }
}

/* -------------------------------- Excel 格式转换 ------------------------------- */

export type ExcelTargetFormat = 'xlsx' | 'xls' | 'csv' | 'ods' | 'html'

export interface ExcelFormatOptions {
  format?: ExcelTargetFormat
}

const EXCEL_FORMAT_EXT: Record<ExcelTargetFormat, string> = {
  xlsx: 'xlsx',
  xls: 'xls',
  csv: 'csv',
  ods: 'ods',
  html: 'html',
}

const EXCEL_FORMAT_MIME: Record<ExcelTargetFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv;charset=utf-8',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  html: 'text/html;charset=utf-8',
}

export async function convertExcelFormat(
  file: Blob,
  options: ExcelFormatOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const format = options.format ?? 'xlsx'
  const base = safeBase(file instanceof File ? file.name : '表格')
  if (format === 'csv') {
    const output = await excelToCsv(file, onProgress)
    return {
      blob: output.blob,
      fileName: output.fileName.replace(/\.zip$/i, '.zip'),
    }
  }
  if (format === 'html') {
    return excelToHtml(file, onProgress)
  }
  const XLSX = await loadXlsx()
  const workbook = await readWorkbook(file, XLSX)
  try {
    const bytes = XLSX.write(workbook, {
      bookType: format,
      type: 'array',
      compression: true,
    })
    onProgress?.(1)
    return {
      blob: bytesToBlob(bytes, EXCEL_FORMAT_MIME[format]),
      fileName: `${base}.${EXCEL_FORMAT_EXT[format]}`,
    }
  } catch {
    throw new ConvertError('invalid-file')
  }
}
