import { describe, expect, it } from 'vitest'
import {
  UnicodeEscapeError,
  decodeUnicodeEscapes,
  encodeUnicodeEscapes,
} from '@/utils/security/unicodeEscape'

describe('encodeUnicodeEscapes', () => {
  it('默认仅转义非 ASCII 并使用 UTF-16 转义', () => {
    expect(encodeUnicodeEscapes('你好, A! 😀')).toBe('\\u4F60\\u597D, A! \\uD83D\\uDE00')
    expect(encodeUnicodeEscapes('café')).toBe('caf\\u00E9')
  })

  it('支持小写字母', () => {
    expect(encodeUnicodeEscapes('你好 😀', { uppercase: false })).toBe(
      '\\u4f60\\u597d \\ud83d\\ude00',
    )
  })

  it('支持码点写法 \\u{XXXXX}', () => {
    expect(encodeUnicodeEscapes('你好, A! 😀', { notation: 'codepoint' })).toBe(
      '\\u{4F60}\\u{597D}, A! \\u{1F600}',
    )
    expect(encodeUnicodeEscapes('é😀', { notation: 'codepoint', uppercase: false })).toBe(
      '\\u{e9}\\u{1f600}',
    )
  })

  it('非 ASCII 模式保留 ASCII 控制字符', () => {
    expect(encodeUnicodeEscapes('A\tB\nC你')).toBe('A\tB\nC\\u4F60')
  })

  it('可同时转义 ASCII 控制字符', () => {
    expect(encodeUnicodeEscapes('A\tB\nC你', { scope: 'nonPrintable' })).toBe(
      'A\\u0009B\\u000AC\\u4F60',
    )
    expect(encodeUnicodeEscapes('A\u007FB', { scope: 'nonPrintable' })).toBe('A\\u007FB')
  })

  it('全部字符模式转义 ASCII', () => {
    expect(encodeUnicodeEscapes('A你', { scope: 'all' })).toBe('\\u0041\\u4F60')
    expect(encodeUnicodeEscapes('A', { scope: 'all', notation: 'codepoint' })).toBe('\\u{41}')
  })

  it('码点写法遇到孤立代理项时回退为 UTF-16 转义', () => {
    expect(encodeUnicodeEscapes('\uD800', { notation: 'codepoint', scope: 'all' })).toBe('\\uD800')
  })
})

describe('decodeUnicodeEscapes', () => {
  it('还原 UTF-16 转义与代理对', () => {
    expect(decodeUnicodeEscapes('\\u4F60\\u597D')).toBe('你好')
    expect(decodeUnicodeEscapes('\\uD83D\\uDE00')).toBe('😀')
    expect(decodeUnicodeEscapes('\\u4f60\\u597d')).toBe('你好')
  })

  it('还原码点转义', () => {
    expect(decodeUnicodeEscapes('\\u{1F600}')).toBe('😀')
    expect(decodeUnicodeEscapes('\\u{4f60}\\u{597d}!')).toBe('你好!')
    expect(decodeUnicodeEscapes('\\u{41}')).toBe('A')
  })

  it('码点转义允许超出 6 位的前导零', () => {
    expect(decodeUnicodeEscapes('\\u{000000000041}')).toBe('A')
    expect(decodeUnicodeEscapes('\\u{000000001F600}')).toBe('😀')
    expect(decodeUnicodeEscapes('\\u{0000000000}')).toBe('\u0000')
  })

  it('混合内容与非转义反斜杠保持原样', () => {
    expect(decodeUnicodeEscapes('a\\u0041b\\u{42}c')).toBe('aAbBc')
    expect(decodeUnicodeEscapes('\\n\\t\\x41')).toBe('\\n\\t\\x41')
  })

  it('双反斜杠表示字面反斜杠', () => {
    expect(decodeUnicodeEscapes('\\\\u0041')).toBe('\\u0041')
  })

  it('非法转义抛出带位置与原因的 UnicodeEscapeError', () => {
    const cases: [string, string, number][] = [
      ['ab\\u12', 'incomplete', 2],
      ['ab\\u', 'incomplete', 2],
      ['ab\\u{1F60', 'incomplete', 2],
      ['ab\\u12G4', 'invalidHex', 2],
      ['ab\\u{}', 'invalidHex', 2],
      ['ab\\u{XYZ}', 'invalidHex', 2],
      ['ab\\u{110000}', 'outOfRange', 2],
      ['ab\\u{000000110000}', 'outOfRange', 2],
      ['ab\\u{000D800}', 'surrogate', 2],
      ['ab\\u{D800}', 'surrogate', 2],
    ]
    for (const [input, reason, index] of cases) {
      let caught: unknown
      try {
        decodeUnicodeEscapes(input)
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(UnicodeEscapeError)
      expect((caught as UnicodeEscapeError).reason).toBe(reason)
      expect((caught as UnicodeEscapeError).index).toBe(index)
    }
  })

  it('错误消息使用简体中文', () => {
    expect(new UnicodeEscapeError('incomplete', 2).message).toBe(
      'Unicode 转义解析失败：转义序列不完整（位置 2）',
    )
    expect(new UnicodeEscapeError('invalidHex', 0).message).toBe(
      'Unicode 转义解析失败：十六进制内容无效（位置 0）',
    )
    expect(new UnicodeEscapeError('outOfRange', 5).message).toBe(
      'Unicode 转义解析失败：码点超出 Unicode 范围（位置 5）',
    )
    expect(new UnicodeEscapeError('surrogate', 1).message).toBe(
      'Unicode 转义解析失败：不允许使用孤立代理项（位置 1）',
    )
  })
})

describe('Unicode 转义往返', () => {
  const sample = 'Hello 你好 café 😀\n\tend'

  it('UTF-16 转义可还原', () => {
    for (const scope of ['nonAscii', 'nonPrintable', 'all'] as const) {
      expect(decodeUnicodeEscapes(encodeUnicodeEscapes(sample, { scope }))).toBe(sample)
    }
  })

  it('码点转义可还原', () => {
    for (const scope of ['nonAscii', 'nonPrintable', 'all'] as const) {
      expect(
        decodeUnicodeEscapes(encodeUnicodeEscapes(sample, { notation: 'codepoint', scope })),
      ).toBe(sample)
    }
  })
})
