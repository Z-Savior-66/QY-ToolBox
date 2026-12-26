import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  contrastReport,
  formatHexColor,
  parseHexColor,
  relativeLuminance,
} from '@/utils/dev/colorContrast'

describe('parseHexColor / formatHexColor', () => {
  it('解析 3 位与 6 位十六进制颜色', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255 })
    expect(parseHexColor('#000000')).toEqual({ r: 0, g: 0, b: 0 })
    expect(parseHexColor(' 123456 ')).toEqual({ r: 0x12, g: 0x34, b: 0x56 })
    expect(parseHexColor('#AbCdEf')).toEqual({ r: 0xab, g: 0xcd, b: 0xef })
  })

  it('忽略透明度并拒绝非法格式', () => {
    expect(parseHexColor('#ffffff80')).toBeNull()
    expect(parseHexColor('#abcd')).toBeNull()
    expect(parseHexColor('#12345')).toBeNull()
    expect(parseHexColor('#ggg')).toBeNull()
    expect(parseHexColor('')).toBeNull()
  })

  it('格式化为小写十六进制颜色', () => {
    expect(formatHexColor({ r: 0, g: 10, b: 255 })).toBe('#000aff')
    expect(formatHexColor({ r: 255, g: 255, b: 255 })).toBe('#ffffff')
  })
})

describe('相对亮度与对比度', () => {
  it('计算相对亮度', () => {
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0)
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBe(1)
    expect(relativeLuminance({ r: 128, g: 128, b: 128 })).toBeCloseTo(0.21586, 4)
  })

  it('计算两色对比度', () => {
    const white = parseHexColor('#fff')!
    const black = parseHexColor('#000')!
    expect(contrastRatio(white, black)).toBe(21)
    expect(contrastRatio(black, white)).toBe(21)
    expect(contrastRatio(white, white)).toBe(1)
    expect(contrastRatio(parseHexColor('#777')!, white)).toBeCloseTo(4.4781, 3)
  })

  it('根据 WCAG 阈值给出对比度报告', () => {
    const white = parseHexColor('#fff')!
    expect(contrastReport(parseHexColor('#000')!, white)).toEqual({
      ratio: 21,
      aaNormal: true,
      aaaNormal: true,
      aaLarge: true,
      aaaLarge: true,
    })
    expect(contrastReport(parseHexColor('#777')!, white)).toMatchObject({
      aaNormal: false,
      aaaNormal: false,
      aaLarge: true,
      aaaLarge: false,
    })
    expect(contrastReport(parseHexColor('#767676')!, white)).toMatchObject({
      aaNormal: true,
      aaaNormal: false,
      aaLarge: true,
      aaaLarge: true,
    })
  })
})
