import {
  BookOpen,
  Braces,
  CalendarClock,
  Contrast,
  Database,
  FileCode2,
  FileJson,
  Fingerprint,
  GitCompareArrows,
  Image,
  KeyRound,
  Link2,
  LockKeyhole,
  Pipette,
  Regex,
  SearchCode,
  Terminal,
  Workflow,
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
  { key: 'jsonToCode', labelKey: 'dev.jsonToCode', icon: Braces },
  { key: 'yamlJson', labelKey: 'dev.yamlJson', icon: FileJson },
  { key: 'xmlJson', labelKey: 'dev.xmlJson', icon: FileCode2 },
  { key: 'tomlJson', labelKey: 'dev.tomlJson', icon: FileCode2 },
  { key: 'sqlFormat', labelKey: 'dev.sqlFormat', icon: Database },
  { key: 'cron', labelKey: 'dev.cron', icon: CalendarClock },
  { key: 'regex', labelKey: 'dev.regex', icon: Regex },
  { key: 'uuid', labelKey: 'dev.uuid', icon: Fingerprint },
  { key: 'hmac', labelKey: 'dev.hmac', icon: LockKeyhole },
  { key: 'color', labelKey: 'dev.color', icon: Pipette },
  { key: 'colorContrast', labelKey: 'dev.colorContrast', icon: Contrast },
  { key: 'urlParse', labelKey: 'dev.urlParse', icon: Link2 },
  { key: 'curl', labelKey: 'dev.curl', icon: Terminal },
  { key: 'httpRef', labelKey: 'dev.httpRef', icon: BookOpen },
  { key: 'imageBase64', labelKey: 'dev.imageBase64', icon: Image },
  { key: 'jsonDiff', labelKey: 'dev.jsonDiff', icon: GitCompareArrows },
  { key: 'jsonPath', labelKey: 'dev.jsonPath', icon: SearchCode },
  { key: 'mermaid', labelKey: 'dev.mermaid', icon: Workflow },
]
