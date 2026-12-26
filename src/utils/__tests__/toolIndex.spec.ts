import { describe, expect, it } from 'vitest'
import { AUDIO_FEATURES } from '@/utils/audioFeatures'
import { CONVERT_FEATURES } from '@/utils/convertFeatures'
import { DEV_FEATURES } from '@/utils/devFeatures'
import { DIGITAL_FEATURES } from '@/utils/digitalFeatures'
import { DOC_FEATURES } from '@/utils/docFeatures'
import { EXTRACT_FEATURES } from '@/utils/extractFeatures'
import { IMAGE_FEATURES } from '@/utils/imageFeatures'
import { OFFICE_FEATURES } from '@/utils/officeFeatures'
import { SECURITY_FEATURES } from '@/utils/securityFeatures'
import {
  GROUP_LABEL_KEYS,
  TOOL_ENTRIES,
  TOOL_ENTRY_MAP,
  parseToolHash,
  toolHash,
  type ToolGroup,
} from '@/utils/toolIndex'
import { UNIT_FEATURES } from '@/utils/unitFeatures'
import { VIDEO_FEATURES } from '@/utils/videoFeatures'

const GROUPS: ToolGroup[] = [
  'image',
  'audio',
  'video',
  'doc',
  'convert',
  'extract',
  'office',
  'digital',
  'security',
  'unit',
  'dev',
]

describe('TOOL_ENTRIES', () => {
  it('汇总所有分组的工具并生成唯一 id', () => {
    const expectedCount =
      IMAGE_FEATURES.length +
      AUDIO_FEATURES.length +
      VIDEO_FEATURES.length +
      DOC_FEATURES.length +
      CONVERT_FEATURES.length +
      EXTRACT_FEATURES.length +
      OFFICE_FEATURES.length +
      DIGITAL_FEATURES.length +
      SECURITY_FEATURES.length +
      UNIT_FEATURES.length +
      DEV_FEATURES.length
    expect(TOOL_ENTRIES).toHaveLength(expectedCount)
    const ids = TOOL_ENTRIES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(TOOL_ENTRY_MAP.size).toBe(TOOL_ENTRIES.length)
  })

  it('每条工具包含完整字段与检索关键词', () => {
    for (const entry of TOOL_ENTRIES) {
      expect(entry.id).toBe(`${entry.group}/${entry.key}`)
      expect(entry.labelKey.length).toBeGreaterThan(0)
      expect(entry.icon).toBeTruthy()
      expect(entry.keywords).toContain(entry.id)
      expect(entry.keywords).toContain(entry.key)
      expect(TOOL_ENTRY_MAP.get(entry.id)).toBe(entry)
    }
  })

  it('覆盖所有工具分组', () => {
    const groups = new Set(TOOL_ENTRIES.map((item) => item.group))
    for (const group of GROUPS) {
      expect(groups.has(group)).toBe(true)
      expect(GROUP_LABEL_KEYS[group]).toBeTruthy()
    }
    expect(Object.keys(GROUP_LABEL_KEYS).sort()).toEqual([...GROUPS].sort())
  })
})

describe('toolHash / parseToolHash', () => {
  it('生成深链接 hash', () => {
    expect(toolHash('digital', 'timestamp')).toBe('#/tool/digital/timestamp')
  })

  it('所有工具都能通过深链接解析回对应条目', () => {
    for (const entry of TOOL_ENTRIES) {
      expect(parseToolHash(toolHash(entry.group, entry.key))).toBe(entry)
    }
  })

  it('非法或不存在的 hash 返回 null', () => {
    expect(parseToolHash('')).toBeNull()
    expect(parseToolHash('#/tool/digital')).toBeNull()
    expect(parseToolHash('#/tool/digital/timestamp/extra')).toBeNull()
    expect(parseToolHash('#/tool/DIGITAL/timestamp')).toBeNull()
    expect(parseToolHash('#/tool/unknown/foo')).toBeNull()
    expect(parseToolHash('#/foo/bar')).toBeNull()
    expect(parseToolHash('#/tool/digital/unknown')).toBeNull()
    expect(parseToolHash('#/tool/digital/timestamp?x=1')).toBeNull()
  })
})
