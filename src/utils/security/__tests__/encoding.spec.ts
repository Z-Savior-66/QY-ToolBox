import { describe, expect, it } from 'vitest'
import {
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  concatBytes,
  decodeUtf8,
  encodeUtf8,
  hexToBytes,
} from '@/utils/security/encoding'

describe('bytesToHex / hexToBytes', () => {
  it('字节数组与十六进制字符串互转', () => {
    const bytes = new Uint8Array([0, 15, 255])
    expect(bytesToHex(bytes)).toBe('000fff')
    expect(bytesToHex(bytes, true)).toBe('000FFF')
    expect(bytesToHex(new Uint8Array())).toBe('')
    expect(Array.from(hexToBytes('00 0f ff')!)).toEqual([0, 15, 255])
  })

  it('解析多种分隔符与前缀', () => {
    expect(Array.from(hexToBytes('0x00, 0xff: 1a')!)).toEqual([0, 255, 26])
    expect(Array.from(hexToBytes('\\x01\\x02')!)).toEqual([1, 2])
    expect(Array.from(hexToBytes('ab-cd；ef')!)).toEqual([171, 205, 239])
    expect(Array.from(hexToBytes('')!)).toEqual([])
    expect(Array.from(hexToBytes('   ')!)).toEqual([])
  })

  it('非法输入返回 null', () => {
    expect(hexToBytes('abc')).toBeNull()
    expect(hexToBytes('zz')).toBeNull()
    expect(hexToBytes('0x1')).toBeNull()
  })
})

describe('Base64 编解码', () => {
  it('编码字节为 Base64 并支持 URL 安全与省略填充', () => {
    expect(bytesToBase64(new TextEncoder().encode('Hello'))).toBe('SGVsbG8=')
    expect(bytesToBase64(new Uint8Array([251, 255, 254]))).toBe('+//+')
    expect(bytesToBase64(new Uint8Array([251, 255, 254]), { urlSafe: true, pad: false })).toBe(
      '-__-',
    )
    expect(bytesToBase64(new Uint8Array())).toBe('')
  })

  it('解析 Base64，兼容空白、URL 安全字符与缺失填充', () => {
    expect(new TextDecoder().decode(base64ToBytes('SGVsbG8=')!)).toBe('Hello')
    expect(new TextDecoder().decode(base64ToBytes('SGVs bG8')!)).toBe('Hello')
    expect(Array.from(base64ToBytes('-__-')!)).toEqual([251, 255, 254])
    expect(Array.from(base64ToBytes('')!)).toEqual([])
  })

  it('非法 Base64 返回 null', () => {
    expect(base64ToBytes('A')).toBeNull()
    expect(base64ToBytes('SGVs!G8=')).toBeNull()
  })
})

describe('UTF-8 与字节拼接', () => {
  it('encodeUtf8 / decodeUtf8 往返文本', () => {
    const bytes = encodeUtf8('清砚')
    expect(Array.from(bytes)).toEqual([0xe6, 0xb8, 0x85, 0xe7, 0xa0, 0x9a])
    expect(decodeUtf8(bytes)).toBe('清砚')
  })

  it('非法 UTF-8 序列解码返回 null', () => {
    expect(decodeUtf8(new Uint8Array([0xff]))).toBeNull()
    expect(decodeUtf8(new Uint8Array([0xe6, 0xb8]))).toBeNull()
  })

  it('concatBytes 按顺序拼接多个字节数组', () => {
    const result = concatBytes(new Uint8Array([1, 2]), new Uint8Array(), new Uint8Array([3]))
    expect(Array.from(result)).toEqual([1, 2, 3])
  })
})
