import { describe, expect, it } from 'vitest'
import { convertUnit, type UnitDef } from '@/utils/unit/convert'
import { UNIT_CATEGORIES } from '@/utils/unit/units'

function category(key: string) {
  const found = UNIT_CATEGORIES.find((item) => item.key === key)
  if (!found) throw new Error(`未知分类：${key}`)
  return found
}

function unitOf(categoryKey: string, unitKey: string): UnitDef {
  const found = category(categoryKey).units.find((item) => item.key === unitKey)
  if (!found) throw new Error(`未知单位：${categoryKey}/${unitKey}`)
  return found
}

describe('UNIT_CATEGORIES 数据完整性', () => {
  it('覆盖 15 类单位且键唯一', () => {
    expect(UNIT_CATEGORIES.map((item) => item.key)).toEqual([
      'length',
      'area',
      'volume',
      'mass',
      'temperature',
      'speed',
      'storage',
      'time',
      'angle',
      'energy',
      'pressure',
      'current',
      'pace',
      'frequency',
      'voltage',
    ])
    expect(new Set(UNIT_CATEGORIES.map((item) => item.key)).size).toBe(UNIT_CATEGORIES.length)
  })

  it('每个分类的默认单位存在，单位定义字段完整', () => {
    for (const group of UNIT_CATEGORIES) {
      const keys = group.units.map((item) => item.key)
      expect(new Set(keys).size).toBe(keys.length)
      expect(keys).toContain(group.defaultFrom)
      expect(keys).toContain(group.defaultTo)
      for (const item of group.units) {
        expect(item.symbol.length).toBeGreaterThan(0)
        expect(item.name.zh.length).toBeGreaterThan(0)
        expect(item.name.en.length).toBeGreaterThan(0)
        expect(Number.isFinite(item.factor)).toBe(true)
        expect(item.factor).toBeGreaterThan(0)
        expect(Number.isFinite(item.offset)).toBe(true)
      }
    }
  })

  it('每个单位与分类内首个单位往返换算不丢失精度', () => {
    for (const group of UNIT_CATEGORIES) {
      for (const item of group.units) {
        const roundTripped = convertUnit(
          convertUnit(42.5, item, group.units[0]),
          group.units[0],
          item,
        )
        expect(roundTripped).toBeCloseTo(42.5, 8)
      }
    }
  })
})

describe('常见单位换算', () => {
  const convert = (categoryKey: string, from: string, to: string, value: number) =>
    convertUnit(value, unitOf(categoryKey, from), unitOf(categoryKey, to))

  it('长度、面积与体积', () => {
    expect(convert('length', 'km', 'm', 1)).toBe(1000)
    expect(convert('length', 'in', 'cm', 1)).toBeCloseTo(2.54)
    expect(convert('length', 'mi', 'm', 1)).toBeCloseTo(1609.344)
    expect(convert('area', 'ha', 'm2', 1)).toBe(10000)
    expect(convert('volume', 'l', 'ml', 1)).toBe(1000)
    expect(convert('volume', 'gal', 'l', 1)).toBeCloseTo(3.785411784)
  })

  it('质量、温度与速度', () => {
    expect(convert('mass', 'kg', 'g', 1)).toBe(1000)
    expect(convert('mass', 'jin', 'g', 1)).toBe(500)
    expect(convert('temperature', 'c', 'f', 0)).toBeCloseTo(32)
    expect(convert('temperature', 'c', 'f', 100)).toBeCloseTo(212)
    expect(convert('temperature', 'c', 'k', 0)).toBeCloseTo(273.15)
    expect(convert('temperature', 'f', 'c', 32)).toBeCloseTo(0)
    expect(convert('temperature', 'k', 'c', 273.15)).toBeCloseTo(0)
    expect(convert('speed', 'kmh', 'ms', 36)).toBeCloseTo(10)
    expect(convert('speed', 'knot', 'ms', 1)).toBeCloseTo(1852 / 3600)
  })

  it('存储、时间与角度', () => {
    expect(convert('storage', 'gb', 'mb', 1)).toBe(1000)
    expect(convert('storage', 'gib', 'mib', 1)).toBe(1024)
    expect(convert('storage', 'b', 'bit', 1)).toBe(8)
    expect(convert('time', 'h', 'min', 1)).toBe(60)
    expect(convert('time', 'd', 'h', 1)).toBe(24)
    expect(convert('angle', 'turn', 'deg', 1)).toBe(360)
    expect(convert('angle', 'deg', 'rad', 180)).toBeCloseTo(Math.PI)
  })

  it('能量、压力、电流、配速、频率与电压', () => {
    expect(convert('energy', 'kcal', 'kj', 1)).toBeCloseTo(4.184)
    expect(convert('energy', 'kwh', 'j', 1)).toBeCloseTo(3.6e6)
    expect(convert('pressure', 'atm', 'pa', 1)).toBe(101325)
    expect(convert('pressure', 'bar', 'kpa', 1)).toBe(100)
    expect(convert('current', 'a', 'ma', 1)).toBe(1000)
    expect(convert('pace', 'min/km', 'min/mi', 5)).toBeCloseTo(8.04672, 5)
    expect(convert('frequency', 'ghz', 'mhz', 1)).toBe(1000)
    expect(convert('voltage', 'kv', 'v', 1)).toBe(1000)
  })
})
