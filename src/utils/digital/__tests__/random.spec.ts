import { describe, expect, it } from 'vitest'
import {
  generateRandomValues,
  randomDecimal,
  randomInteger,
  type RandomRequest,
} from '@/utils/digital/random'

const baseRequest: RandomRequest = {
  min: 1,
  max: 10,
  count: 5,
  unique: false,
  integer: true,
  decimals: 0,
}

describe('randomInteger', () => {
  it('生成闭区间内的整数', () => {
    for (let index = 0; index < 50; index += 1) {
      const value = randomInteger(1, 6)
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(1)
      expect(value).toBeLessThanOrEqual(6)
    }
    expect(randomInteger(5, 5)).toBe(5)
    expect(randomInteger(-3, -3)).toBe(-3)
  })

  it('支持超过 32 位宽度的区间', () => {
    const min = 0
    const max = 2 ** 40
    const value = randomInteger(min, max)
    expect(Number.isInteger(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(min)
    expect(value).toBeLessThanOrEqual(max)
  })

  it('范围非法时抛出错误', () => {
    expect(() => randomInteger(5, 1)).toThrow('INVALID_RANGE')
    expect(() => randomInteger(0, 0.5)).toThrow('INVALID_RANGE')
  })
})

describe('randomDecimal', () => {
  it('生成指定小数位数的范围内数值', () => {
    for (let index = 0; index < 30; index += 1) {
      const value = randomDecimal(1.5, 2.5, 2)
      expect(value).toBeGreaterThanOrEqual(1.5)
      expect(value).toBeLessThanOrEqual(2.5)
      expect(Math.round(value * 100) / 100).toBe(value)
    }
  })
})

describe('generateRandomValues', () => {
  it('生成指定数量的整数与小数', () => {
    const integers = generateRandomValues({ ...baseRequest, count: 20 })
    expect(integers.error).toBeUndefined()
    expect(integers.values).toHaveLength(20)
    for (const value of integers.values) {
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(1)
      expect(value).toBeLessThanOrEqual(10)
    }

    const decimals = generateRandomValues({
      ...baseRequest,
      min: 0,
      max: 1,
      count: 8,
      integer: false,
      decimals: 3,
    })
    expect(decimals.values).toHaveLength(8)
    for (const value of decimals.values) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
      expect(Math.round(value * 1000) / 1000).toBe(value)
    }
  })

  it('唯一模式下结果不重复', () => {
    const response = generateRandomValues({
      ...baseRequest,
      min: 1,
      max: 10,
      count: 10,
      unique: true,
    })
    expect(response.error).toBeUndefined()
    expect(new Set(response.values).size).toBe(10)
    expect([...response.values].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('唯一模式在范围过大时仍保证数量与唯一性', () => {
    const response = generateRandomValues({
      ...baseRequest,
      min: 0,
      max: 500_000,
      count: 200,
      unique: true,
    })
    expect(response.error).toBeUndefined()
    expect(new Set(response.values).size).toBe(200)
    for (const value of response.values) {
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(500_000)
    }
  })

  it('按范围与数量限制返回对应错误', () => {
    expect(generateRandomValues({ ...baseRequest, min: 10, max: 1 })).toEqual({
      values: [],
      error: 'invalidRange',
    })
    expect(generateRandomValues({ ...baseRequest, min: Number.NaN }) ).toEqual({
      values: [],
      error: 'invalidRange',
    })
    expect(generateRandomValues({ ...baseRequest, min: 1.2, max: 1.8 })).toEqual({
      values: [],
      error: 'invalidRange',
    })
    expect(
      generateRandomValues({ ...baseRequest, min: 1, max: 10, count: 11, unique: true }),
    ).toEqual({
      values: [],
      error: 'uniqueExceedsRange',
    })
    expect(
      generateRandomValues({ ...baseRequest, min: -9e15, max: 9e15, count: 1, unique: true }),
    ).toEqual({ values: [], error: 'rangeTooLarge' })
  })

  it('数量被限制在 1 到 1000 之间', () => {
    expect(generateRandomValues({ ...baseRequest, count: 0 }).values).toHaveLength(1)
    expect(generateRandomValues({ ...baseRequest, count: 5000 }).values).toHaveLength(1000)
  })
})
