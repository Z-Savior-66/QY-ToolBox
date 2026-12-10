/** 读取所选文件的摘要信息：页数、工作表数、图片尺寸等 */
import JSZip from 'jszip'
import type { ConvertKind } from '@/utils/convertFeatures'
import { readFileText } from './common'

export type ConvertFileMeta =
  | { type: 'pages'; count: number }
  | { type: 'sheets'; count: number }
  | { type: 'slides'; count: number }
  | { type: 'paragraphs'; count: number }
  | { type: 'image'; width: number; height: number }
  | { type: 'items'; count: number }
  | { type: 'keys'; count: number }
  | { type: 'table'; rows: number; columns: number }

const MAX_JSON_BYTES = 5 * 1024 * 1024

export async function probeConvertFileMeta(
  kind: ConvertKind,
  file: File,
): Promise<ConvertFileMeta | null> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  try {
    if (kind === 'pdf') return await probePdf(file)
    if (kind === 'scan') {
      return file.type === 'application/pdf' || extension === 'pdf'
        ? await probePdf(file)
        : await probeImage(file)
    }
    if (kind === 'excel') return extension === 'csv' ? await probeCsv(file) : await probeWorkbook(file)
    if (kind === 'word') return await probeDocx(file)
    if (kind === 'ppt') return await probePptx(file)
    if (kind === 'image') return await probeImage(file)
    if (kind === 'json') return await probeJson(file)
    if (kind === 'csv') return await probeCsv(file)
  } catch {
    return null
  }
  return null
}

async function probePdf(file: File): Promise<ConvertFileMeta | null> {
  const { pdfjs } = await import('@/utils/pdfPreview')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  try {
    return doc.numPages ? { type: 'pages', count: doc.numPages } : null
  } finally {
    await doc.destroy()
  }
}

async function probeWorkbook(file: File): Promise<ConvertFileMeta | null> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), {
    type: 'array',
    bookSheets: true,
  })
  return workbook.SheetNames.length ? { type: 'sheets', count: workbook.SheetNames.length } : null
}

async function probeCsv(file: File): Promise<ConvertFileMeta | null> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(await readFileText(file), { type: 'string' })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const reference = sheet?.['!ref']
  if (!reference) return null
  const range = XLSX.utils.decode_range(reference)
  return {
    type: 'table',
    rows: range.e.r - range.s.r + 1,
    columns: range.e.c - range.s.c + 1,
  }
}

async function probeDocx(file: File): Promise<ConvertFileMeta | null> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const entry = zip.file('word/document.xml')
  if (!entry) return null
  const xml = await entry.async('string')
  const count = (xml.match(/<w:p(?:\s|>)/g) ?? []).length
  return count ? { type: 'paragraphs', count } : null
}

async function probePptx(file: File): Promise<ConvertFileMeta | null> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const entry = zip.file('ppt/presentation.xml')
  if (!entry) return null
  const xml = await entry.async('string')
  const count = (xml.match(/<p:sldId\s/g) ?? []).length
  return count ? { type: 'slides', count } : null
}

async function probeImage(file: File): Promise<ConvertFileMeta | null> {
  if (/\.(?:heic|heif)$/i.test(file.name)) return null
  const bitmap = await createImageBitmap(file)
  try {
    return { type: 'image', width: bitmap.width, height: bitmap.height }
  } finally {
    bitmap.close()
  }
}

async function probeJson(file: File): Promise<ConvertFileMeta | null> {
  if (file.size > MAX_JSON_BYTES) return null
  const data: unknown = JSON.parse(await readFileText(file))
  if (Array.isArray(data)) return { type: 'items', count: data.length }
  if (data && typeof data === 'object') return { type: 'keys', count: Object.keys(data).length }
  return null
}
