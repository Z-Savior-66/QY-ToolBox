/** 文本与 UTF-8 字节表示的进制互转 */

export type TextRadixBase = 2 | 8 | 10 | 16

export const TEXT_RADIX_BASES: TextRadixBase[] = [2, 8, 10, 16]

/** 每个字节在指定进制下的固定宽度；十进制不补零 */
function byteWidth(base: TextRadixBase): number {
  switch (base) {
    case 2:
      return 8
    case 8:
      return 3
    case 16:
      return 2
    default:
      return 0
  }
}

export interface EncodeOptions {
  base: TextRadixBase
  /** 空格、逗号、换行等分隔符 */
  separator: string
  uppercase: boolean
  /** 补零到固定字节宽度 */
  pad: boolean
}

export function textToRadix(text: string, options: EncodeOptions): string {
  const bytes = new TextEncoder().encode(text)
  const width = options.pad ? byteWidth(options.base) : 0
  return Array.from(bytes, (byte) => {
    const value = byte.toString(options.base)
    const padded = width ? value.padStart(width, '0') : value
    return options.uppercase ? padded.toUpperCase() : padded
  }).join(options.separator)
}

export interface DecodeResult {
  text: string
  error?: 'invalidToken' | 'invalidUtf8'
  /** 校验失败的原始片段 */
  invalidToken?: string
}

/** 解析用户输入的字节串：支持空白、逗号、分号和 0x 前缀 */
export function radixToText(input: string, base: TextRadixBase): DecodeResult {
  const tokens = input
    .replace(/0x/gi, '')
    .split(/[\s,;，；]+/)
    .filter(Boolean)
  if (!tokens.length) return { text: '' }

  const bytes = new Uint8Array(tokens.length)
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    const validPattern =
      base === 2 ? /^[01]+$/ : base === 8 ? /^[0-7]+$/ : base === 10 ? /^\d+$/ : /^[0-9a-f]+$/i
    const value = validPattern.test(token) ? parseInt(token, base) : Number.NaN
    if (!Number.isFinite(value) || value > 255) {
      return { text: '', error: 'invalidToken', invalidToken: token }
    }
    bytes[index] = value
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { text }
  } catch {
    return { text: '', error: 'invalidUtf8' }
  }
}
