import { describe, expect, it } from 'vitest'
import {
  TEXT_RADIX_BASES,
  radixToText,
  textToRadix,
  type EncodeOptions,
} from '@/utils/digital/textRadix'

const hexOptions: EncodeOptions = {
  base: 16,
  separator: ' ',
  uppercase: false,
  pad: true,
}

describe('TEXT_RADIX_BASES', () => {
  it('包含 2、8、10、16 进制', () => {
    expect(TEXT_RADIX_BASES).toEqual([2, 8, 10, 16])
  })
})

describe('textToRadix', () => {
  it('按 UTF-8 字节编码为指定进制', () => {
    expect(textToRadix('A', hexOptions)).toBe('41')
    expect(textToRadix('清', hexOptions)).toBe('e6 b8 85')
    expect(textToRadix('Hi', { base: 16, separator: ',', uppercase: true, pad: true })).toBe(
      '48,69',
    )
    expect(textToRadix('A', { base: 2, separator: '', uppercase: false, pad: true })).toBe(
      '01000001',
    )
    expect(textToRadix('A', { base: 8, separator: '-', uppercase: false, pad: true })).toBe('101')
    expect(textToRadix('A', { base: 10, separator: ' ', uppercase: false, pad: true })).toBe('65')
  })

  it('不补零时去掉前导零', () => {
    expect(textToRadix('A', { base: 16, separator: ' ', uppercase: false, pad: false })).toBe(
      '41',
    )
    expect(textToRadix('\n', { base: 16, separator: ' ', uppercase: true, pad: false })).toBe('A')
  })
})

describe('radixToText', () => {
  it('解析不同进制字节串为文本', () => {
    expect(radixToText('48 65 6c 6c 6f', 16)).toEqual({ text: 'Hello' })
    expect(radixToText('e6 b8 85', 16)).toEqual({ text: '清' })
    expect(radixToText('0xE6, 0xB8; 0x85', 16)).toEqual({ text: '清' })
    expect(radixToText('01001000 01101001', 2)).toEqual({ text: 'Hi' })
    expect(radixToText('110 151', 8)).toEqual({ text: 'Hi' })
    expect(radixToText('72 105', 10)).toEqual({ text: 'Hi' })
  })

  it('空输入返回空文本', () => {
    expect(radixToText('   ', 16)).toEqual({ text: '' })
  })

  it('遇到非法片段返回 invalidToken', () => {
    expect(radixToText('48 zz', 16)).toEqual({ text: '', error: 'invalidToken', invalidToken: 'zz' })
    expect(radixToText('256', 10)).toEqual({ text: '', error: 'invalidToken', invalidToken: '256' })
    expect(radixToText('2', 2)).toEqual({ text: '', error: 'invalidToken', invalidToken: '2' })
    expect(radixToText('8', 8)).toEqual({ text: '', error: 'invalidToken', invalidToken: '8' })
  })

  it('无法按 UTF-8 解码时返回 invalidUtf8', () => {
    expect(radixToText('ff', 16)).toEqual({ text: '', error: 'invalidUtf8' })
    expect(radixToText('e6 b8', 16)).toEqual({ text: '', error: 'invalidUtf8' })
  })
})
