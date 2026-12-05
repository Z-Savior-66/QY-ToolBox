import {
  ArrowLeftRight,
  Barcode,
  Binary,
  BookOpen,
  Box,
  Braces,
  Briefcase,
  Calculator,
  Calendar,
  CaseSensitive,
  Clock,
  CloudDownload,
  Compass,
  Eraser,
  FileArchive,
  FileCode,
  FileCode2,
  FileText,
  Flame,
  FolderArchive,
  Footprints,
  Gauge,
  HardDrive,
  Hash,
  Image,
  KeyRound,
  Languages,
  Link,
  Link2,
  ListOrdered,
  Lock,
  MessageCircle,
  MonitorPlay,
  Music2,
  Percent,
  PlugZap,
  QrCode,
  Radio,
  ReceiptText,
  Ruler,
  ScanBarcode,
  ScanQrCode,
  ScanText,
  Shield,
  ShieldCheck,
  Square,
  Text,
  Thermometer,
  Timer,
  Type,
  Unlink,
  Video,
  Weight,
  Zap,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface PlaceholderFeature {
  key: string
  labelKey: string
  icon: Component
}

export interface PlaceholderGroup {
  key: string
  labelKey: string
  icon: Component
  features: PlaceholderFeature[]
}

/** 常用工具占位分组，后续按分组逐步实现 */
export const PLACEHOLDER_GROUPS: PlaceholderGroup[] = [
  {
    key: 'extract',
    labelKey: 'nav.extract',
    icon: CloudDownload,
    features: [
      { key: 'douyin', labelKey: 'extract.douyin', icon: Music2 },
      { key: 'kuaishou', labelKey: 'extract.kuaishou', icon: Video },
      { key: 'bilibili', labelKey: 'extract.bilibili', icon: MonitorPlay },
      { key: 'xiaohongshu', labelKey: 'extract.xiaohongshu', icon: BookOpen },
      { key: 'weibo', labelKey: 'extract.weibo', icon: MessageCircle },
      { key: 'generic', labelKey: 'extract.generic', icon: Link2 },
    ],
  },
  {
    key: 'office',
    labelKey: 'nav.office',
    icon: Briefcase,
    features: [
      { key: 'qrGenerate', labelKey: 'office.qrGenerate', icon: QrCode },
      { key: 'qrParse', labelKey: 'office.qrParse', icon: ScanQrCode },
      { key: 'textDiff', labelKey: 'office.textDiff', icon: ArrowLeftRight },
      { key: 'wordCount', labelKey: 'office.wordCount', icon: ListOrdered },
      { key: 'caseConvert', labelKey: 'office.caseConvert', icon: CaseSensitive },
      { key: 'textDedupe', labelKey: 'office.textDedupe', icon: Eraser },
      { key: 'invoice', labelKey: 'office.invoice', icon: ReceiptText },
      { key: 'barcodeGenerate', labelKey: 'office.barcodeGenerate', icon: Barcode },
      { key: 'barcodeParse', labelKey: 'office.barcodeParse', icon: ScanBarcode },
      { key: 'imageOcr', labelKey: 'office.imageOcr', icon: ScanText },
      { key: 'multiLangOcr', labelKey: 'office.multiLangOcr', icon: Languages },
      { key: 'textToImage', labelKey: 'office.textToImage', icon: Image },
      { key: 'markdownEditor', labelKey: 'office.markdownEditor', icon: FileText },
      { key: 'unzip', labelKey: 'office.unzip', icon: FolderArchive },
      { key: 'zip', labelKey: 'office.zip', icon: FileArchive },
      { key: 'password', labelKey: 'office.password', icon: KeyRound },
      { key: 'jsonEditor', labelKey: 'office.jsonEditor', icon: Braces },
    ],
  },
  {
    key: 'digital',
    labelKey: 'nav.digital',
    icon: Calculator,
    features: [
      { key: 'timestamp', labelKey: 'digital.timestamp', icon: Clock },
      { key: 'radix', labelKey: 'digital.radix', icon: Binary },
      { key: 'random', labelKey: 'digital.random', icon: Hash },
      { key: 'dateCalc', labelKey: 'digital.dateCalc', icon: Calendar },
      { key: 'percent', labelKey: 'digital.percent', icon: Percent },
      { key: 'rmbUpper', labelKey: 'digital.rmbUpper', icon: Type },
      { key: 'radixToText', labelKey: 'digital.radixToText', icon: FileText },
      { key: 'textToRadix', labelKey: 'digital.textToRadix', icon: Binary },
    ],
  },
  {
    key: 'security',
    labelKey: 'nav.security',
    icon: Lock,
    features: [
      { key: 'md5', labelKey: 'security.md5', icon: Hash },
      { key: 'sha256', labelKey: 'security.sha256', icon: ShieldCheck },
      { key: 'base64', labelKey: 'security.base64', icon: FileCode },
      { key: 'url', labelKey: 'security.url', icon: Link },
      { key: 'aes', labelKey: 'security.aes', icon: Lock },
      { key: 'base64Decode', labelKey: 'security.base64Decode', icon: FileCode2 },
      { key: 'urlDecode', labelKey: 'security.urlDecode', icon: Unlink },
      { key: 'utf8Encode', labelKey: 'security.utf8Encode', icon: Type },
      { key: 'utf8Decode', labelKey: 'security.utf8Decode', icon: Text },
      { key: 'sha1', labelKey: 'security.sha1', icon: Shield },
      { key: 'sha512', labelKey: 'security.sha512', icon: ShieldCheck },
      { key: 'md2', labelKey: 'security.md2', icon: Hash },
    ],
  },
  {
    key: 'unit',
    labelKey: 'nav.unit',
    icon: Ruler,
    features: [
      { key: 'length', labelKey: 'unit.length', icon: Ruler },
      { key: 'area', labelKey: 'unit.area', icon: Square },
      { key: 'volume', labelKey: 'unit.volume', icon: Box },
      { key: 'mass', labelKey: 'unit.mass', icon: Weight },
      { key: 'temperature', labelKey: 'unit.temperature', icon: Thermometer },
      { key: 'speed', labelKey: 'unit.speed', icon: Gauge },
      { key: 'storage', labelKey: 'unit.storage', icon: HardDrive },
      { key: 'time', labelKey: 'unit.time', icon: Timer },
      { key: 'angle', labelKey: 'unit.angle', icon: Compass },
      { key: 'energy', labelKey: 'unit.energy', icon: Flame },
      { key: 'pressure', labelKey: 'unit.pressure', icon: Gauge },
      { key: 'current', labelKey: 'unit.current', icon: PlugZap },
      { key: 'pace', labelKey: 'unit.pace', icon: Footprints },
      { key: 'frequency', labelKey: 'unit.frequency', icon: Radio },
      { key: 'voltage', labelKey: 'unit.voltage', icon: Zap },
    ],
  },
]

/** 视频处理之前的占位分组 */
export const PLACEHOLDER_GROUPS_BEFORE_VIDEO = PLACEHOLDER_GROUPS.slice(0, 0)
/** 音频处理之后的占位分组 */
export const PLACEHOLDER_GROUPS_AFTER_AUDIO = PLACEHOLDER_GROUPS
