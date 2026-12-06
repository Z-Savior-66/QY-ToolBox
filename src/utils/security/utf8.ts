/** UTF-8 文本与十六进制字节的互转 */
import { decodeUtf8, encodeUtf8, hexToBytes } from './encoding'

export interface Utf8EncodeOptions {
  uppercase: boolean
  /** 为每个字节添加 0x 前缀 */
  prefix: boolean
  /** 字节之间的分隔符 */
  separator: string
}

/** 文本编码为 UTF-8 十六进制字节 */
export function encodeUtf8Hex(text: string, options: Utf8EncodeOptions): string {
  const bytes = encodeUtf8(text)
  return Array.from(bytes, (byte) => {
    const hex = byte.toString(16).padStart(2, '0')
    return (options.prefix ? '0x' : '') + (options.uppercase ? hex.toUpperCase() : hex)
  }).join(options.separator)
}

export type Utf8DecodeError = 'invalidHex' | 'invalidUtf8'

export interface Utf8DecodeResult {
  text: string
  error?: Utf8DecodeError
}

/** 十六进制字节按 UTF-8 解码为文本 */
export function decodeUtf8Hex(input: string): Utf8DecodeResult {
  const bytes = hexToBytes(input)
  if (!bytes) return { text: '', error: 'invalidHex' }
  const text = decodeUtf8(bytes)
  if (text === null) return { text: '', error: 'invalidUtf8' }
  return { text }
}
