import {
  Archive,
  ArrowLeftRight,
  Barcode,
  Braces,
  CaseSensitive,
  Dices,
  Eraser,
  FileArchive,
  FileText,
  FolderArchive,
  Image,
  KeyRound,
  Languages,
  ListOrdered,
  MonitorPlay,
  Package,
  QrCode,
  ReceiptText,
  ScanBarcode,
  ScanQrCode,
  ScanText,
  SpellCheck,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface OfficeFeature {
  key: string
  labelKey: string
  icon: Component
}

/** 办公辅助工具列表 */
export const OFFICE_FEATURES: OfficeFeature[] = [
  { key: 'qrGenerate', labelKey: 'office.qrGenerate', icon: QrCode },
  { key: 'qrParse', labelKey: 'office.qrParse', icon: ScanQrCode },
  { key: 'barcodeGenerate', labelKey: 'office.barcodeGenerate', icon: Barcode },
  { key: 'barcodeParse', labelKey: 'office.barcodeParse', icon: ScanBarcode },
  { key: 'textDiff', labelKey: 'office.textDiff', icon: ArrowLeftRight },
  { key: 'wordCount', labelKey: 'office.wordCount', icon: ListOrdered },
  { key: 'caseConvert', labelKey: 'office.caseConvert', icon: CaseSensitive },
  { key: 'textDedupe', labelKey: 'office.textDedupe', icon: Eraser },
  { key: 'invoice', labelKey: 'office.invoice', icon: ReceiptText },
  { key: 'imageOcr', labelKey: 'office.imageOcr', icon: ScanText },
  { key: 'multiLangOcr', labelKey: 'office.multiLangOcr', icon: Languages },
  { key: 'textToImage', labelKey: 'office.textToImage', icon: Image },
  { key: 'markdownEditor', labelKey: 'office.markdownEditor', icon: FileText },
  { key: 'unzip', labelKey: 'office.unzip', icon: FolderArchive },
  { key: 'zip', labelKey: 'office.zip', icon: FileArchive },
  { key: 'gzip', labelKey: 'office.gzip', icon: Archive },
  { key: 'tar', labelKey: 'office.tar', icon: Package },
  { key: 'screenRecord', labelKey: 'office.screenRecord', icon: MonitorPlay },
  { key: 'password', labelKey: 'office.password', icon: KeyRound },
  { key: 'jsonEditor', labelKey: 'office.jsonEditor', icon: Braces },
  { key: 'zhConvert', labelKey: 'office.zhConvert', icon: Languages },
  { key: 'pinyin', labelKey: 'office.pinyin', icon: SpellCheck },
  { key: 'mockData', labelKey: 'office.mockData', icon: Dices },
]
