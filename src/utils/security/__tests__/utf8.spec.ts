import { describe, expect, it } from 'vitest'
import { decodeUtf8Hex, encodeUtf8Hex } from '@/utils/security/utf8'

describe('encodeUtf8Hex', () => {
  it('按 UTF-8 字节输出十六进制，支持大小写、前缀与分隔符', () => {
    expect(encodeUtf8Hex('A', { uppercase: false, prefix: false, separator: '' })).toBe('41')
    expect(encodeUtf8Hex('清', { uppercase: false, prefix: false, separator: ' ' })).toBe('e6 b8 85')
    expect(encodeUtf8Hex('清', { uppercase: true, prefix: true, separator: ' ' })).toBe(
      '0xE6 0xB8 0x85',
    )
    expect(encodeUtf8Hex('Hi', { uppercase: false, prefix: false, separator: ',' })).toBe('48,69')
    expect(encodeUtf8Hex('', { uppercase: true, prefix: true, separator: ' ' })).toBe('')
  })
})

describe('decodeUtf8Hex', () => {
  it('把十六进制字节解码为 UTF-8 文本', () => {
    expect(decodeUtf8Hex('e6 b8 85')).toEqual({ text: '清' })
    expect(decodeUtf8Hex('0x48, 0x69')).toEqual({ text: 'Hi' })
    expect(decodeUtf8Hex('')).toEqual({ text: '' })
  })

  it('区分非法十六进制与非法 UTF-8 字节', () => {
    expect(decodeUtf8Hex('zz')).toEqual({ text: '', error: 'invalidHex' })
    expect(decodeUtf8Hex('abc')).toEqual({ text: '', error: 'invalidHex' })
    expect(decodeUtf8Hex('ff')).toEqual({ text: '', error: 'invalidUtf8' })
  })
})
