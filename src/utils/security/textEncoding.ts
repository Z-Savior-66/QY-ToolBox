import { base64ToBytes, bytesToBase64, bytesToHex, hexToBytes } from './encoding'

export type TextCharset =
  | 'utf-8'
  | 'gbk'
  | 'gb18030'
  | 'big5'
  | 'shift_jis'
  | 'euc-kr'
  | 'utf-16le'
  | 'utf-16be'
  | 'windows-1252'

export type ByteFormat = 'hex' | 'base64' | 'percent'

/** 浏览器没有原生编码器的字符集不列入可编码范围 */
export const ENCODABLE_CHARSETS: TextCharset[] = ['utf-8', 'gbk', 'utf-16le', 'utf-16be']

export const DECODABLE_CHARSETS: TextCharset[] = [
  'utf-8',
  'gbk',
  'gb18030',
  'big5',
  'shift_jis',
  'euc-kr',
  'utf-16le',
  'utf-16be',
  'windows-1252',
]

export interface EncodeOutput {
  bytes: Uint8Array
  /** 有字符无法用目标字符集表示，已被替换 */
  lossy: boolean
}

let gbkModulePromise: Promise<typeof import('gbk.js')> | null = null

interface GbkApi {
  encode(text: string): number[]
  decode(bytes: number[] | Uint8Array): string
}

// gbk.js 是 CommonJS 包，Vite 预构建后通常只能从 default 上取到实现
async function loadGbk(): Promise<GbkApi> {
  const module = await (gbkModulePromise ??= import('gbk.js'))
  const api = (module as { encode?: GbkApi['encode'] }).encode
    ? (module as unknown as GbkApi)
    : (module as { default?: GbkApi }).default
  if (!api?.encode) throw new Error('GBK_UNAVAILABLE')
  return api
}

function encodeUtf16(text: string, littleEndian: boolean): Uint8Array {
  const bytes = new Uint8Array(text.length * 2)
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index)
    bytes[index * 2] = littleEndian ? code & 0xff : code >> 8
    bytes[index * 2 + 1] = littleEndian ? code >> 8 : code & 0xff
  }
  return bytes
}

export async function encodeTextBytes(text: string, charset: TextCharset): Promise<EncodeOutput> {
  switch (charset) {
    case 'utf-8':
      return { bytes: new TextEncoder().encode(text), lossy: false }
    case 'utf-16le':
      return { bytes: encodeUtf16(text, true), lossy: false }
    case 'utf-16be':
      return { bytes: encodeUtf16(text, false), lossy: false }
    case 'gbk': {
      const gbk = await loadGbk()
      const bytes = Uint8Array.from(gbk.encode(text))
      return { bytes, lossy: decodeTextBytes(bytes, 'gbk') !== text }
    }
    default:
      throw new Error('UNSUPPORTED_CHARSET')
  }
}

/** 按字符集严格解码；字节非法时返回 null */
export function decodeTextBytes(bytes: Uint8Array, charset: TextCharset): string | null {
  try {
    return new TextDecoder(charset, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

export function formatBytesValue(bytes: Uint8Array, format: ByteFormat): string {
  switch (format) {
    case 'base64':
      return bytesToBase64(bytes)
    case 'percent':
      return Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0').toUpperCase()}`).join('')
    default:
      return bytesToHex(bytes, true).replace(/(..)(?=..)/g, '$1 ')
  }
}

export function parseBytesValue(input: string, format: ByteFormat): Uint8Array | null {
  if (!input.trim()) return new Uint8Array()
  if (format === 'base64') return base64ToBytes(input)
  if (format === 'percent') {
    const cleaned = input.replace(/%/g, '').replace(/\\x/gi, '')
    return hexToBytes(cleaned)
  }
  return hexToBytes(input)
}
