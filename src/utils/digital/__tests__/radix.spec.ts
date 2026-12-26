import { describe, expect, it } from 'vitest'
import {
  convertRadix,
  isValidBase,
  parseRadixValue,
  toRadixString,
} from '@/utils/digital/radix'

describe('isValidBase', () => {
  it('仅接受 2 到 36 的整数进制', () => {
    expect(isValidBase(2)).toBe(true)
    expect(isValidBase(16)).toBe(true)
    expect(isValidBase(36)).toBe(true)
    expect(isValidBase(1)).toBe(false)
    expect(isValidBase(37)).toBe(false)
    expect(isValidBase(8.5)).toBe(false)
  })
})

describe('parseRadixValue', () => {
  it('解析任意进制整数并支持正负号、空白与下划线', () => {
    expect(parseRadixValue('ff', 16)).toEqual({ value: 255n })
    expect(parseRadixValue('-FF', 16)).toEqual({ value: -255n })
    expect(parseRadixValue('+1_000', 10)).toEqual({ value: 1000n })
    expect(parseRadixValue(' 1010 ', 2)).toEqual({ value: 10n })
    expect(parseRadixValue('zz', 36)).toEqual({ value: 1295n })
    expect(parseRadixValue('9007199254740993', 10)).toEqual({ value: 9007199254740993n })
  })

  it('仅剥离与进制一致的前缀', () => {
    expect(parseRadixValue('0xff', 16)).toEqual({ value: 255n })
    expect(parseRadixValue('0b1010', 2)).toEqual({ value: 10n })
    expect(parseRadixValue('0o17', 8)).toEqual({ value: 15n })
    expect(parseRadixValue('0d42', 10)).toEqual({ value: 42n })
    expect(parseRadixValue('0x1', 10)).toEqual({ value: null, invalidChar: 'x' })
  })

  it('返回非法字符或空结果', () => {
    expect(parseRadixValue('102', 2)).toEqual({ value: null, invalidChar: '2' })
    expect(parseRadixValue('', 10)).toEqual({ value: null })
    expect(parseRadixValue('-', 10)).toEqual({ value: null })
    expect(parseRadixValue('0x', 16)).toEqual({ value: null })
  })
})

describe('toRadixString', () => {
  it('输出指定进制字符串并支持大小写与负数', () => {
    expect(toRadixString(0n, 16)).toBe('0')
    expect(toRadixString(255n, 16)).toBe('ff')
    expect(toRadixString(255n, 16, true)).toBe('FF')
    expect(toRadixString(-255n, 16)).toBe('-ff')
    expect(toRadixString(9007199254740993n, 16)).toBe('20000000000001')
  })
})

describe('convertRadix', () => {
  it('在常见进制间转换', () => {
    expect(convertRadix('255', 10, 16)).toEqual({ value: 'ff', issue: null })
    expect(convertRadix('ff', 16, 2)).toEqual({ value: '11111111', issue: null })
    expect(convertRadix('-1010', 2, 10)).toEqual({ value: '-10', issue: null })
  })

  it('校验进制、空输入与非法字符', () => {
    expect(convertRadix('10', 1, 10)).toEqual({ value: '', issue: 'invalidBase' })
    expect(convertRadix('10', 10, 37)).toEqual({ value: '', issue: 'invalidBase' })
    expect(convertRadix('   ', 10, 16)).toEqual({ value: '', issue: 'empty' })
    expect(convertRadix('zz', 10, 16)).toEqual({
      value: '',
      issue: 'invalidChar',
      invalidChar: 'z',
    })
    expect(convertRadix('+', 10, 2)).toEqual({
      value: '',
      issue: 'empty',
      invalidChar: undefined,
    })
  })
})
