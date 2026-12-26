/** HTML 实体编解码：支持命名实体、十进制与十六进制数字实体 */
import { decodeHTML, encodeNonAsciiHTML } from 'entities'

export type HtmlEntityStyle = 'named' | 'decimal' | 'hex'

export interface HtmlEntityEncodeOptions {
  style?: HtmlEntityStyle
  /** 仅编码 HTML 特殊字符（& < > " '），保留非 ASCII 字符原样 */
  specialOnly?: boolean
  /** 十六进制实体的字母大写 */
  uppercase?: boolean
}

const SPECIAL_NAMED: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}

function isSpecial(char: string): boolean {
  return Object.prototype.hasOwnProperty.call(SPECIAL_NAMED, char)
}

/** 把文本编码为 HTML 实体；命名格式下没有命名实体的字符回退为十进制实体 */
export function encodeHtmlEntities(input: string, options: HtmlEntityEncodeOptions = {}): string {
  const style = options.style ?? 'named'
  const specialOnly = options.specialOnly ?? false
  const uppercase = options.uppercase ?? true

  // 默认命名格式直接交给 entities 处理：特殊字符与全部非 ASCII 编码，无命名实体时用十进制
  if (style === 'named' && !specialOnly) return encodeNonAsciiHTML(input)

  let result = ''
  for (const char of input) {
    const codePoint = char.codePointAt(0) ?? 0
    if (!isSpecial(char)) {
      if (specialOnly || codePoint <= 0x7f) {
        result += char
        continue
      }
    }
    if (style === 'named') {
      result += SPECIAL_NAMED[char]
    } else if (style === 'decimal') {
      result += `&#${codePoint};`
    } else {
      const hex = codePoint.toString(16)
      result += `&#x${uppercase ? hex.toUpperCase() : hex};`
    }
  }
  return result
}

/** 解码命名实体与十进制、十六进制数字实体；无法识别的片段原样保留 */
export function decodeHtmlEntities(input: string): string {
  return decodeHTML(input)
}
