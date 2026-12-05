import {
  Combine,
  FileLock2,
  FileMinus2,
  FileOutput,
  Files,
  ListOrdered,
  LockOpen,
  Minimize2,
  Scissors,
  Split,
  Stamp,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface DocFeature {
  key: string
  labelKey: string
  icon: Component
  kind: 'pdf' | 'excel'
  multiple?: boolean
}

/** 文档处理工具列表 */
export const DOC_FEATURES: DocFeature[] = [
  { key: 'pdfMerge', labelKey: 'doc.pdfMerge', icon: Files, kind: 'pdf', multiple: true },
  { key: 'pdfSplit', labelKey: 'doc.pdfSplit', icon: Scissors, kind: 'pdf' },
  { key: 'pdfCompress', labelKey: 'doc.pdfCompress', icon: Minimize2, kind: 'pdf' },
  { key: 'pdfExtract', labelKey: 'doc.pdfExtract', icon: FileOutput, kind: 'pdf' },
  { key: 'pdfDelete', labelKey: 'doc.pdfDelete', icon: FileMinus2, kind: 'pdf' },
  { key: 'pdfUnlock', labelKey: 'doc.pdfUnlock', icon: LockOpen, kind: 'pdf' },
  { key: 'pdfEncrypt', labelKey: 'doc.pdfEncrypt', icon: FileLock2, kind: 'pdf' },
  { key: 'excelMerge', labelKey: 'doc.excelMerge', icon: Combine, kind: 'excel', multiple: true },
  { key: 'excelSplit', labelKey: 'doc.excelSplit', icon: Split, kind: 'excel' },
  { key: 'pdfWatermark', labelKey: 'doc.pdfWatermark', icon: Stamp, kind: 'pdf' },
  { key: 'pdfPages', labelKey: 'doc.pdfPages', icon: ListOrdered, kind: 'pdf' },
]
