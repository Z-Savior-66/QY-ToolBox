import { describe, expect, it } from 'vitest'
import {
  DECODABLE_CHARSETS,
  ENCODABLE_CHARSETS,
  decodeTextBytes,
  encodeTextBytes,
  formatBytesValue,
  parseBytesValue,
  type TextCharset,
} from '@/utils/security/textEncoding'

describe('字符集常量', () => {
  it('区分可编码与可解码字符集', () => {
    expect(ENCODABLE_CHARSETS).toEqual(['utf-8', 'gbk', 'utf-16le', 'utf-16be'])
    expect(DECODABLE_CHARSETS).toEqual([
      'utf-8',
      'gbk',
      'gb18030',
      'big5',
      'shift_jis',
      'euc-kr',
      'utf-16le',
      'utf-16be',
      'windows-1252',
    ])
  })
})

describe('encodeTextBytes', () => {
  it('编码 UTF-8、UTF-16LE 与 UTF-16BE', async () => {
    expect(await encodeTextBytes('Hi', 'utf-8')).toEqual({
      bytes: new Uint8Array([0x48, 0x69]),
      lossy: false,
    })
    expect(await encodeTextBytes('你好', 'utf-16le')).toEqual({
      bytes: new Uint8Array([0x60, 0x4f, 0x7d, 0x59]),
      lossy: false,
    })
    expect(await encodeTextBytes('A', 'utf-16be')).toEqual({
      bytes: new Uint8Array([0, 65]),
      lossy: false,
    })
  })

  it('编码 GBK 并标记无法表示的字符', async () => {
    expect(await encodeTextBytes('你好', 'gbk')).toEqual({
      bytes: new Uint8Array([0xc4, 0xe3, 0xba, 0xc3]),
      lossy: false,
    })
    const emoji = await encodeTextBytes('😀', 'gbk')
    expect(emoji.lossy).toBe(true)
  })

  it('不支持编码的字符集抛出错误', async () => {
    await expect(encodeTextBytes('x', 'big5' as TextCharset)).rejects.toThrow(
      'UNSUPPORTED_CHARSET',
    )
  })
})

describe('decodeTextBytes', () => {
  it('按字符集严格解码', () => {
    expect(decodeTextBytes(new Uint8Array([0xe6, 0xb8, 0x85]), 'utf-8')).toBe('清')
    expect(decodeTextBytes(new Uint8Array([0xc4, 0xe3, 0xba, 0xc3]), 'gbk')).toBe('你好')
    expect(decodeTextBytes(new Uint8Array([0x60, 0x4f, 0x7d, 0x59]), 'utf-16le')).toBe('你好')
    expect(decodeTextBytes(new Uint8Array([0, 65]), 'utf-16be')).toBe('A')
  })

  it('非法字节序列返回 null', () => {
    expect(decodeTextBytes(new Uint8Array([0xff]), 'utf-8')).toBeNull()
    expect(decodeTextBytes(new Uint8Array([0xe6, 0xb8]), 'utf-8')).toBeNull()
  })
})

describe('formatBytesValue / parseBytesValue', () => {
  const bytes = new Uint8Array([0xe4, 0xb8, 0xad])

  it('格式化字节为 Hex、Base64 与 Percent 编码', () => {
    expect(formatBytesValue(bytes, 'hex')).toBe('E4 B8 AD')
    expect(formatBytesValue(bytes, 'base64')).toBe('5Lit')
    expect(formatBytesValue(bytes, 'percent')).toBe('%E4%B8%AD')
    expect(formatBytesValue(new Uint8Array(), 'percent')).toBe('')
  })

  it('解析 Hex、Base64 与 Percent 输入', () => {
    expect(Array.from(parseBytesValue('0xE4 0xB8 0xAD', 'hex')!)).toEqual([0xe4, 0xb8, 0xad])
    expect(Array.from(parseBytesValue('5Lit', 'base64')!)).toEqual([0xe4, 0xb8, 0xad])
    expect(Array.from(parseBytesValue('%E4%B8%AD', 'percent')!)).toEqual([0xe4, 0xb8, 0xad])
    expect(Array.from(parseBytesValue('\\xE4\\xB8\\xAD', 'percent')!)).toEqual([0xe4, 0xb8, 0xad])
    expect(Array.from(parseBytesValue('  ', 'hex')!)).toEqual([])
  })

  it('非法输入返回 null', () => {
    expect(parseBytesValue('zz', 'hex')).toBeNull()
    expect(parseBytesValue('A', 'base64')).toBeNull()
    expect(parseBytesValue('%ZZ', 'percent')).toBeNull()
  })
})
