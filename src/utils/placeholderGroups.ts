import {
  Binary,
  Box,
  Calculator,
  Calendar,
  Clock,
  Compass,
  FileCode,
  FileCode2,
  FileText,
  Flame,
  Footprints,
  Gauge,
  HardDrive,
  Hash,
  Link,
  Lock,
  Percent,
  PlugZap,
  Radio,
  Ruler,
  Shield,
  ShieldCheck,
  Square,
  Text,
  Thermometer,
  Timer,
  Type,
  Unlink,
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
