import { describe, expect, it } from 'vitest'
import {
  adjustByPercent,
  formatNumber,
  percentChange,
  percentOf,
  percentRatio,
} from '@/utils/digital/percent'

describe('formatNumber', () => {
  it('去掉浮点噪声并限制有效小数', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0.3')
    expect(formatNumber(1 / 3)).toBe('0.333333333333')
    expect(formatNumber(1e21)).toBe('1e+21')
    expect(formatNumber(-0)).toBe('0')
    expect(formatNumber(Number.NaN)).toBe('')
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('')
  })
})

describe('百分比计算', () => {
  it('percentOf 计算百分比数值', () => {
    expect(percentOf(20, 150)).toBe(30)
    expect(percentOf(0, 150)).toBe(0)
    expect(percentOf(12.5, 80)).toBe(10)
  })

  it('percentRatio 计算占比，总额为零返回 null', () => {
    expect(percentRatio(25, 200)).toBe(12.5)
    expect(percentRatio(1, 3)).toBeCloseTo(33.3333333333)
    expect(percentRatio(5, 0)).toBeNull()
  })

  it('percentChange 计算变化率，原值为零返回 null', () => {
    expect(percentChange(100, 120)).toBe(20)
    expect(percentChange(100, 80)).toBe(-20)
    expect(percentChange(0, 5)).toBeNull()
  })

  it('adjustByPercent 按正负百分比增减', () => {
    expect(adjustByPercent(200, 10)).toBeCloseTo(220)
    expect(adjustByPercent(200, -10)).toBeCloseTo(180)
    expect(adjustByPercent(200, 0)).toBe(200)
  })
})
