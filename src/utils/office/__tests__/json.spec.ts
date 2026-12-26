import { describe, expect, it } from 'vitest'
import {
  jsonValueType,
  parseJson,
  sortJsonKeys,
  stringifyJson,
} from '@/utils/office/json'

describe('parseJson', () => {
  it('解析合法 JSON', () => {
    expect(parseJson('{"a":1,"b":[true,null]}')).toEqual({
      ok: true,
      value: { a: 1, b: [true, null] },
    })
    expect(parseJson('"text"')).toEqual({ ok: true, value: 'text' })
  })

  it('解析失败时返回错误信息', () => {
    const result = parseJson('{')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message.length).toBeGreaterThan(0)
    }
  })

  it('尽可能定位错误所在行列', () => {
    const multiline = parseJson('{\n  "a": 1,\n  "b":\n}')
    expect(multiline).toMatchObject({ ok: false, line: 4, column: 1 })

    const singleLine = parseJson('{"a": }')
    expect(singleLine).toMatchObject({ ok: false, line: 1, column: 7 })

    const trailing = parseJson('[1,2,]')
    expect(trailing).toMatchObject({ ok: false, line: 1, column: 6 })
  })
})

describe('sortJsonKeys', () => {
  it('递归排序对象键并保留数组顺序', () => {
    const input = {
      b: 1,
      a: { d: [{ z: 1, a: 2 }, 3], c: 4 },
    }
    const sorted = sortJsonKeys(input) as {
      a: { c: number; d: [{ a: number; z: number }, number] }
      b: number
    }
    expect(Object.keys(sorted)).toEqual(['a', 'b'])
    expect(Object.keys(sorted.a)).toEqual(['c', 'd'])
    expect(Object.keys(sorted.a.d[0])).toEqual(['a', 'z'])
    expect(sorted.a.d[1]).toBe(3)
    expect(sortJsonKeys(null)).toBeNull()
    expect(sortJsonKeys('x')).toBe('x')
  })
})

describe('stringifyJson', () => {
  it('按缩进输出并可选择排序键名', () => {
    expect(stringifyJson({ b: 1, a: 2 }, 2)).toBe('{\n  "b": 1,\n  "a": 2\n}')
    expect(stringifyJson({ b: 1, a: 2 }, 2, true)).toBe('{\n  "a": 2,\n  "b": 1\n}')
    expect(stringifyJson([1, 2], 0)).toBe('[1,2]')
  })
})

describe('jsonValueType', () => {
  it('返回 JSON 值类型名称', () => {
    expect(jsonValueType(null)).toBe('null')
    expect(jsonValueType([])).toBe('array')
    expect(jsonValueType({})).toBe('object')
    expect(jsonValueType('x')).toBe('string')
    expect(jsonValueType(1)).toBe('number')
    expect(jsonValueType(true)).toBe('boolean')
    expect(jsonValueType(undefined)).toBe('undefined')
  })
})
