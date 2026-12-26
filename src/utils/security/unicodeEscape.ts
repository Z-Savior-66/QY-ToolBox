/** 文本与 Unicode 转义（\uXXXX / \u{XXXXX}）互转 */

export type UnicodeNotation = 'utf16' | 'codepoint'
export type UnicodeScope = 'nonAscii' | 'nonPrintable' | 'all'

export interface UnicodeEncodeOptions {
  /** utf16 输出 \uXXXX（增补平面用代理对）；codepoint 输出 \u{XXXXX} */
  notation?: UnicodeNotation
  /** 转义范围：仅非 ASCII、非 ASCII 与 ASCII 控制字符、全部字符 */
  scope?: UnicodeScope
  uppercase?: boolean
}

export type UnicodeDecodeErrorReason = 'incomplete' | 'invalidHex' | 'outOfRange' | 'surrogate'

const ERROR_MESSAGES: Record<UnicodeDecodeErrorReason, string> = {
  incomplete: '转义序列不完整',
  invalidHex: '十六进制内容无效',
  outOfRange: '码点超出 Unicode 范围',
  surrogate: '不允许使用孤立代理项',
}

export class UnicodeEscapeError extends Error {
  readonly index: number
  readonly reason: UnicodeDecodeErrorReason

  constructor(reason: UnicodeDecodeErrorReason, index: number) {
    super(`Unicode 转义解析失败：${ERROR_MESSAGES[reason]}（位置 ${index}）`)
    this.name = 'UnicodeEscapeError'
    this.reason = reason
    this.index = index
  }
}

function shouldEscape(codePoint: number, scope: UnicodeScope): boolean {
  if (scope === 'all') return true
  if (scope === 'nonPrintable') {
    return codePoint > 0x7f || codePoint < 0x20 || codePoint === 0x7f
  }
  return codePoint > 0x7f
}

function formatHex(value: number, minLength: number, uppercase: boolean): string {
  const hex = value.toString(16).padStart(minLength, '0')
  return uppercase ? hex.toUpperCase() : hex
}

function escapeCodePoint(
  codePoint: number,
  notation: UnicodeNotation,
  uppercase: boolean,
): string {
  if (notation === 'codepoint') {
    // 孤立代理项无法用标量码点表示，回退为 UTF-16 转义以保证可还原
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
      return `\\u${formatHex(codePoint, 4, uppercase)}`
    }
    return `\\u{${formatHex(codePoint, 1, uppercase)}}`
  }
  if (codePoint <= 0xffff) return `\\u${formatHex(codePoint, 4, uppercase)}`
  const offset = codePoint - 0x10000
  const high = 0xd800 + (offset >> 10)
  const low = 0xdc00 + (offset & 0x3ff)
  return `\\u${formatHex(high, 4, uppercase)}\\u${formatHex(low, 4, uppercase)}`
}

/** 把文本编码为 Unicode 转义序列 */
export function encodeUnicodeEscapes(input: string, options: UnicodeEncodeOptions = {}): string {
  const notation = options.notation ?? 'utf16'
  const scope = options.scope ?? 'nonAscii'
  const uppercase = options.uppercase ?? true
  let result = ''
  for (const char of input) {
    const codePoint = char.codePointAt(0) ?? 0
    result += shouldEscape(codePoint, scope)
      ? escapeCodePoint(codePoint, notation, uppercase)
      : char
  }
  return result
}

function parseHex(segment: string, index: number): number {
  if (!/^[0-9a-fA-F]+$/.test(segment)) throw new UnicodeEscapeError('invalidHex', index)
  return Number.parseInt(segment, 16)
}

/** 把文本中的 \uXXXX、\u{XXXXX} 转义还原为字符；非法转义抛出 UnicodeEscapeError */
export function decodeUnicodeEscapes(input: string): string {
  let result = ''
  let index = 0
  while (index < input.length) {
    const char = input[index]
    if (char !== '\\') {
      result += char
      index += 1
      continue
    }

    const next = input[index + 1]
    if (next === '\\') {
      result += '\\'
      index += 2
      continue
    }
    if (next !== 'u') {
      result += char
      index += 1
      continue
    }

    if (input[index + 2] === '{') {
      const close = input.indexOf('}', index + 3)
      if (close === -1) throw new UnicodeEscapeError('incomplete', index)
      const hex = input.slice(index + 3, close)
      if (!hex) throw new UnicodeEscapeError('invalidHex', index)
      if (!/^[0-9a-fA-F]+$/.test(hex)) throw new UnicodeEscapeError('invalidHex', index)
      // 先去掉前导零再判断位数，避免 \u{000D800} 被误判为超范围
      const normalized = hex.replace(/^0+/, '') || '0'
      if (normalized.length > 6) throw new UnicodeEscapeError('outOfRange', index)
      const codePoint = Number.parseInt(normalized, 16)
      if (codePoint > 0x10ffff) throw new UnicodeEscapeError('outOfRange', index)
      if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
        throw new UnicodeEscapeError('surrogate', index)
      }
      result += String.fromCodePoint(codePoint)
      index = close + 1
      continue
    }

    const hex = input.slice(index + 2, index + 6)
    if (hex.length < 4) {
      if (!/^[0-9a-fA-F]*$/.test(hex)) throw new UnicodeEscapeError('invalidHex', index)
      throw new UnicodeEscapeError('incomplete', index)
    }
    result += String.fromCharCode(parseHex(hex, index))
    index += 6
  }
  return result
}
