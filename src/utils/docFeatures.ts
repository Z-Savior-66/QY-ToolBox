import {
  ClipboardList,
  Combine,
  Crop,
  FileLock2,
  FileMinus2,
  FileOutput,
  Files,
  GitCompare,
  Hash,
  ImagePlus,
  Images,
  LayoutGrid,
  ListOrdered,
  LockOpen,
  Minimize2,
  Scissors,
  ScanText,
  Signature,
  Split,
  Stamp,
  Wrench,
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
  {
    key: 'pdfOcr',
    labelKey: 'doc.pdfOcr',
    icon: ScanText,
    kind: 'pdf',
  },
  { key: 'pdfPageNumbers', labelKey: 'doc.pdfPageNumbers', icon: Hash, kind: 'pdf' },
  { key: 'pdfCrop', labelKey: 'doc.pdfCrop', icon: Crop, kind: 'pdf' },
  { key: 'pdfForm', labelKey: 'doc.pdfForm', icon: ClipboardList, kind: 'pdf' },
  { key: 'pdfStamp', labelKey: 'doc.pdfStamp', icon: ImagePlus, kind: 'pdf' },
  { key: 'pdfCompare', labelKey: 'doc.pdfCompare', icon: GitCompare, kind: 'pdf' },
  { key: 'pdfRepair', labelKey: 'doc.pdfRepair', icon: Wrench, kind: 'pdf' },
  { key: 'pdfNup', labelKey: 'doc.pdfNup', icon: LayoutGrid, kind: 'pdf' },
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
  { key: 'pdfExtractImages', labelKey: 'doc.pdfExtractImages', icon: Images, kind: 'pdf' },
  { key: 'pdfSignature', labelKey: 'doc.pdfSignature', icon: Signature, kind: 'pdf' },
]
