import { describe, expect, it } from 'vitest'
import {
  convertUnit,
  formatResult,
  fromBase,
  parseInputValue,
  toBase,
  type UnitDef,
} from '@/utils/unit/convert'

const meter: UnitDef = {
  key: 'm',
  symbol: 'm',
  name: { zh: '米', en: 'Meter' },
  factor: 1,
  offset: 0,
}

const kilometer: UnitDef = {
  key: 'km',
  symbol: 'km',
  name: { zh: '千米', en: 'Kilometer' },
  factor: 1000,
  offset: 0,
}

const celsius: UnitDef = {
  key: 'c',
  symbol: '°C',
  name: { zh: '摄氏度', en: 'Celsius' },
  factor: 1,
  offset: 0,
}

const fahrenheit: UnitDef = {
  key: 'f',
  symbol: '°F',
  name: { zh: '华氏度', en: 'Fahrenheit' },
  factor: 5 / 9,
  offset: -160 / 9,
}

describe('单位换算核心', () => {
  it('在线性单位间换算', () => {
    expect(toBase(2, kilometer)).toBe(2000)
    expect(fromBase(2000, kilometer)).toBe(2)
    expect(convertUnit(1.5, kilometer, meter)).toBe(1500)
    expect(convertUnit(250, meter, kilometer)).toBeCloseTo(0.25)
  })

  it('带偏移的单位可正确往返', () => {
    expect(convertUnit(0, celsius, fahrenheit)).toBeCloseTo(32)
    expect(convertUnit(100, celsius, fahrenheit)).toBeCloseTo(212)
    expect(convertUnit(32, fahrenheit, celsius)).toBeCloseTo(0)
    expect(convertUnit(-40, celsius, fahrenheit)).toBeCloseTo(-40)
  })
})

describe('parseInputValue', () => {
  it('解析常规数字并容忍千分位与空格', () => {
    expect(parseInputValue('123')).toBe(123)
    expect(parseInputValue(' 1,234.5 ')).toBe(1234.5)
    expect(parseInputValue('.5')).toBe(0.5)
    expect(parseInputValue('-2e3')).toBe(-2000)
    expect(parseInputValue('1e999')).toBeNull()
  })

  it('空值与非法格式返回 null', () => {
    expect(parseInputValue('')).toBeNull()
    expect(parseInputValue('   ')).toBeNull()
    expect(parseInputValue('abc')).toBeNull()
    expect(parseInputValue('1.2.3')).toBeNull()
    expect(parseInputValue('1,2,3')).toBe(123)
  })
})

describe('formatResult', () => {
  it('按有效数字输出并去掉浮点噪声', () => {
    expect(formatResult(0)).toBe('0')
    expect(formatResult(-0)).toBe('0')
    expect(formatResult(1 / 3)).toBe('0.3333333333')
    expect(formatResult(100)).toBe('100')
    expect(formatResult(1 / 3, 4)).toBe('0.3333')
  })

  it('极大与极小值使用指数形式', () => {
    expect(formatResult(1.5e16)).toBe('1.5e+16')
    expect(formatResult(1e15)).toBe('1e+15')
    expect(formatResult(1e-10)).toBe('1e-10')
    expect(formatResult(Number.POSITIVE_INFINITY)).toBe('')
  })
})
