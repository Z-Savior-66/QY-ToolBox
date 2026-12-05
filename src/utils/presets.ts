/** 常用尺寸预设 */
export interface SizePreset {
  id: string
  width: number
  height: number
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'avatar', width: 800, height: 800 },
  { id: 'douyin', width: 1080, height: 1920 },
  { id: 'moments', width: 1080, height: 1080 },
  { id: 'xiaohongshu', width: 1080, height: 1440 },
  { id: 'weibo', width: 1200, height: 900 },
  { id: 'article-cover', width: 900, height: 383 },
]

/** 按 ID 查找预设 */
export function getSizePreset(id: string): SizePreset | undefined {
  return SIZE_PRESETS.find((preset) => preset.id === id)
}
