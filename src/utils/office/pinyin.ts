export type PinyinMode = 'tone' | 'number' | 'plain' | 'first'

let modulePromise: Promise<typeof import('pinyin-pro')> | null = null

/** 汉字转拼音；词典较大，首次调用时按需加载 */
export async function convertToPinyin(text: string, mode: PinyinMode): Promise<string> {
  if (!text) return ''
  const { pinyin } = await (modulePromise ??= import('pinyin-pro'))
  const common = {
    nonZh: 'consecutive' as const,
    separator: ' ',
    type: 'string' as const,
  }
  switch (mode) {
    case 'number':
      return pinyin(text, { ...common, toneType: 'num' })
    case 'plain':
      return pinyin(text, { ...common, toneType: 'none' })
    case 'first':
      return pinyin(text, { ...common, pattern: 'first', toneType: 'none' })
    default:
      return pinyin(text, { ...common, toneType: 'symbol' })
  }
}
