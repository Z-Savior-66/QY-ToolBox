import { describe, expect, it } from 'vitest'
import { formatAmountLower, toRmbUpper } from '@/utils/digital/rmb'

describe('toRmbUpper', () => {
  it('转换常见金额为中文大写', () => {
    expect(toRmbUpper('0')).toEqual({ text: '零元整' })
    expect(toRmbUpper('10.05')).toEqual({ text: '壹拾元零伍分' })
    expect(toRmbUpper('0.5')).toEqual({ text: '伍角整' })
    expect(toRmbUpper('0.05')).toEqual({ text: '伍分' })
    expect(toRmbUpper('1234.56')).toEqual({ text: '壹仟贰佰叁拾肆元伍角陆分' })
    expect(toRmbUpper('-12.3')).toEqual({ text: '负壹拾贰元叁角整' })
  })

  it('处理跨零与分组单位', () => {
    expect(toRmbUpper('1001')).toEqual({ text: '壹仟零壹元整' })
    expect(toRmbUpper('10001')).toEqual({ text: '壹万零壹元整' })
    expect(toRmbUpper('10000')).toEqual({ text: '壹万元整' })
    expect(toRmbUpper('100000000')).toEqual({ text: '壹亿元整' })
    expect(toRmbUpper('100000001')).toEqual({ text: '壹亿零壹元整' })
    expect(toRmbUpper('1000000000000')).toEqual({ text: '壹万亿元整' })
  })

  it('容忍千分位、货币符号与省略写法', () => {
    expect(toRmbUpper('¥1,234.56')).toEqual({ text: '壹仟贰佰叁拾肆元伍角陆分' })
    expect(toRmbUpper('人民币100元')).toEqual({ text: '壹佰元整' })
    expect(toRmbUpper('1.')).toEqual({ text: '壹元整' })
    expect(toRmbUpper('.5')).toEqual({ text: '伍角整' })
  })

  it('返回空、格式、精度与过大错误', () => {
    expect(toRmbUpper('  ')).toEqual({ text: '', error: 'empty' })
    expect(toRmbUpper('abc')).toEqual({ text: '', error: 'format' })
    expect(toRmbUpper('1.234')).toEqual({ text: '', error: 'precision' })
    expect(toRmbUpper('12345678901234567')).toEqual({ text: '', error: 'tooLarge' })
  })
})

describe('formatAmountLower', () => {
  it('保留两位小数并添加千分位', () => {
    expect(formatAmountLower('1234.5')).toBe('1,234.50')
    expect(formatAmountLower('¥1,000')).toBe('1,000.00')
    expect(formatAmountLower('abc')).toBe('')
    expect(formatAmountLower('')).toBe('')
  })
})
