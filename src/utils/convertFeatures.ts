import {
  ArrowLeftRight,
  Braces,
  FileCode2,
  FileDown,
  FileImage,
  FileOutput,
  FileSpreadsheet,
  FileText,
  Images,
  Pilcrow,
  Presentation,
  ScanText,
  Table,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export type ConvertKind =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'ppt'
  | 'image'
  | 'json'
  | 'csv'
  | 'html'
  | 'markdown'
  | 'scan'

export interface ConvertFeature {
  key: string
  labelKey: string
  icon: Component
  kind: ConvertKind
  /** 多个文件合并为一个输出；否则逐个转换，多个结果打包为 ZIP */
  merge?: boolean
}

/** 文档转换工具列表 */
export const CONVERT_FEATURES: ConvertFeature[] = [
  { key: 'pdfToWord', labelKey: 'doc.pdfToWord', icon: FileText, kind: 'pdf' },
  { key: 'pdfToExcel', labelKey: 'doc.pdfToExcel', icon: FileSpreadsheet, kind: 'pdf' },
  { key: 'pdfToPpt', labelKey: 'doc.pdfToPpt', icon: Presentation, kind: 'pdf' },
  { key: 'wordToPdf', labelKey: 'doc.wordToPdf', icon: FileOutput, kind: 'word' },
  { key: 'excelToPdf', labelKey: 'doc.excelToPdf', icon: FileDown, kind: 'excel' },
  { key: 'pptToPdf', labelKey: 'doc.pptToPdf', icon: FileOutput, kind: 'ppt' },
  { key: 'jsonToExcel', labelKey: 'doc.jsonToExcel', icon: Braces, kind: 'json' },
  { key: 'imageToPdf', labelKey: 'doc.imageToPdf', icon: FileImage, kind: 'image', merge: true },
  { key: 'pdfToText', labelKey: 'doc.pdfToText', icon: FileText, kind: 'pdf' },
  { key: 'pdfToImage', labelKey: 'doc.pdfToImage', icon: Images, kind: 'pdf' },
  { key: 'imageToExcel', labelKey: 'doc.imageToExcel', icon: Table, kind: 'image' },
  { key: 'htmlToWord', labelKey: 'doc.htmlToWord', icon: FileCode2, kind: 'html' },
  { key: 'wordToMarkdown', labelKey: 'doc.wordToMarkdown', icon: Pilcrow, kind: 'word' },
  { key: 'pdfFormatConvert', labelKey: 'doc.pdfFormatConvert', icon: ArrowLeftRight, kind: 'pdf' },
  { key: 'excelToJson', labelKey: 'doc.excelToJson', icon: Braces, kind: 'excel' },
  { key: 'wordToTxt', labelKey: 'doc.wordToTxt', icon: FileText, kind: 'word' },
  { key: 'wordToHtml', labelKey: 'doc.wordToHtml', icon: FileCode2, kind: 'word' },
  { key: 'wordFormatConvert', labelKey: 'doc.wordFormatConvert', icon: ArrowLeftRight, kind: 'word' },
  { key: 'csvToExcel', labelKey: 'doc.csvToExcel', icon: Table, kind: 'csv' },
  { key: 'excelFormatConvert', labelKey: 'doc.excelFormatConvert', icon: ArrowLeftRight, kind: 'excel' },
  { key: 'excelToCsv', labelKey: 'doc.excelToCsv', icon: Table, kind: 'excel' },
  { key: 'htmlToMarkdown', labelKey: 'doc.htmlToMarkdown', icon: FileCode2, kind: 'html' },
  { key: 'excelToHtml', labelKey: 'doc.excelToHtml', icon: FileCode2, kind: 'excel' },
  { key: 'excelToTxt', labelKey: 'doc.excelToTxt', icon: FileText, kind: 'excel' },
  { key: 'excelToMarkdown', labelKey: 'doc.excelToMarkdown', icon: Pilcrow, kind: 'excel' },
  { key: 'markdownToHtml', labelKey: 'doc.markdownToHtml', icon: FileCode2, kind: 'markdown' },
  { key: 'pdfToMarkdown', labelKey: 'doc.pdfToMarkdown', icon: Pilcrow, kind: 'pdf' },
  {
    key: 'ocrToWord',
    labelKey: 'doc.ocrToWord',
    icon: ScanText,
    kind: 'scan',
    merge: true,
  },
]

export const CONVERT_FEATURE_MAP = new Map(CONVERT_FEATURES.map((item) => [item.key, item]))

export const CONVERT_ACCEPT: Record<ConvertKind, string> = {
  pdf: '.pdf,application/pdf',
  word: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  excel:
    '.xlsx,.xls,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv',
  ppt: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
  image: 'image/*,.heic,.heif,.avif',
  json: '.json,application/json',
  csv: '.csv,text/csv',
  html: '.html,.htm,text/html',
  markdown: '.md,.markdown,text/markdown',
  scan: '.pdf,application/pdf,image/*,.heic,.heif,.avif',
}

const CONVERT_EXTENSIONS: Record<ConvertKind, string[]> = {
  pdf: ['pdf'],
  word: ['docx'],
  excel: ['xlsx', 'xls', 'xlsm', 'csv'],
  ppt: ['pptx'],
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'],
  json: ['json'],
  csv: ['csv'],
  html: ['html', 'htm'],
  markdown: ['md', 'markdown'],
  scan: ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'],
}

export function convertAccepts(kind: ConvertKind, file: File): boolean {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (CONVERT_EXTENSIONS[kind].includes(extension)) return true
  if (kind === 'image') return file.type.startsWith('image/')
  if (kind === 'scan') return file.type === 'application/pdf' || file.type.startsWith('image/')
  if (kind === 'pdf') return file.type === 'application/pdf'
  if (kind === 'html') return file.type === 'text/html'
  return false
}
