import {
  CalendarClock,
  Database,
  FileCode2,
  FileJson,
  Fingerprint,
  KeyRound,
  Link2,
  LockKeyhole,
  Pipette,
  Regex,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface DevFeature {
  key: string
  labelKey: string
  icon: Component
}

/** 开发工具列表 */
export const DEV_FEATURES: DevFeature[] = [
  { key: 'jwt', labelKey: 'dev.jwt', icon: KeyRound },
  { key: 'regex', labelKey: 'dev.regex', icon: Regex },
  { key: 'uuid', labelKey: 'dev.uuid', icon: Fingerprint },
  { key: 'hmac', labelKey: 'dev.hmac', icon: LockKeyhole },
  { key: 'yamlJson', labelKey: 'dev.yamlJson', icon: FileJson },
  { key: 'xmlJson', labelKey: 'dev.xmlJson', icon: FileCode2 },
  { key: 'tomlJson', labelKey: 'dev.tomlJson', icon: FileCode2 },
  { key: 'sqlFormat', labelKey: 'dev.sqlFormat', icon: Database },
  { key: 'cron', labelKey: 'dev.cron', icon: CalendarClock },
  { key: 'color', labelKey: 'dev.color', icon: Pipette },
  { key: 'urlParse', labelKey: 'dev.urlParse', icon: Link2 },
]
