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
export const PLACEHOLDER_GROUPS: PlaceholderGroup[] = []

/** 视频处理之前的占位分组 */
export const PLACEHOLDER_GROUPS_BEFORE_VIDEO = PLACEHOLDER_GROUPS.slice(0, 0)
/** 音频处理之后的占位分组 */
export const PLACEHOLDER_GROUPS_AFTER_AUDIO = PLACEHOLDER_GROUPS
