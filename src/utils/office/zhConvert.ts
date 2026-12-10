export type ZhConvertDirection = 's2t' | 's2tw' | 's2twp' | 's2hk' | 't2s' | 'tw2s' | 'hk2s'

interface DirectionConfig {
  from: string
  to: string
}

const DIRECTIONS: Record<ZhConvertDirection, DirectionConfig> = {
  s2t: { from: 'cn', to: 't' },
  s2tw: { from: 'cn', to: 'tw' },
  s2twp: { from: 'cn', to: 'twp' },
  s2hk: { from: 'cn', to: 'hk' },
  t2s: { from: 't', to: 'cn' },
  tw2s: { from: 'tw', to: 'cn' },
  hk2s: { from: 'hk', to: 'cn' },
}

let modulePromise: Promise<typeof import('opencc-js')> | null = null
const converters = new Map<ZhConvertDirection, (text: string) => string>()

/** 繁简转换；OpenCC 词典较大，首次调用时按需加载 */
export async function convertChinese(
  text: string,
  direction: ZhConvertDirection,
): Promise<string> {
  if (!text) return ''
  let converter = converters.get(direction)
  if (!converter) {
    const module = await (modulePromise ??= import('opencc-js'))
    converter = module.default.Converter(DIRECTIONS[direction])
    converters.set(direction, converter)
  }
  return converter(text)
}
