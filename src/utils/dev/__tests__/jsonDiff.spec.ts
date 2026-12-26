import { describe, expect, it } from 'vitest'
import {
  diffJson,
  formatJsonPath,
  parseJsonText,
  type JsonValue,
} from '@/utils/dev/jsonDiff'

describe('parseJsonText', () => {
  it('解析有效 JSON', () => {
    expect(parseJsonText('{"a":1,"b":[true,null]}')).toEqual({
      ok: true,
      value: { a: 1, b: [true, null] },
    })
  })

  it('空输入单独标记', () => {
    expect(parseJsonText('   ')).toMatchObject({ ok: false, empty: true })
  })

  it('解析失败时提取行列号', () => {
    const result = parseJsonText('{\n  "a": 1,\n}')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.line).toBe(3)
    expect(result.column).toBe(1)
    expect(result.message.length).toBeGreaterThan(0)
  })

  it('解析失败时给出原始报错', () => {
    const result = parseJsonText('{"a":}')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.empty).toBeUndefined()
    expect(result.message).toContain('JSON')
  })
})

describe('formatJsonPath', () => {
  it('生成点号与括号路径', () => {
    expect(formatJsonPath([])).toBe('$')
    expect(formatJsonPath(['user', 'name'])).toBe('$.user.name')
    expect(formatJsonPath(['items', 2, 'id'])).toBe('$.items[2].id')
    expect(formatJsonPath(['$ref', 'a.b', 'x y', 0])).toBe('$["$ref"]["a.b"]["x y"][0]')
  })
})

describe('diffJson', () => {
  it('忽略键顺序：键顺序不同但内容一致时判定相同', () => {
    const left = { a: 1, b: { c: [1, 2, { x: true, y: null }] } }
    const right = { b: { c: [1, 2, { y: null, x: true }] }, a: 1 }
    const result = diffJson(left, right)
    expect(result.identical).toBe(true)
    expect(result.changes).toEqual([])
    expect(result.summary.total).toBe(0)
  })

  it('识别嵌套的新增、删除、修改与类型变化', () => {
    const left: JsonValue = {
      a: 1,
      b: { c: [1, 2] },
      d: 'x',
      e: null,
      removedObj: { k: 1 },
    }
    const right: JsonValue = {
      a: 1,
      b: { c: [1, 3, 4] },
      d: 2,
      f: true,
      addedObj: { k: 2 },
    }
    const result = diffJson(left, right)
    expect(result.identical).toBe(false)
    expect(result.changes).toEqual([
      { kind: 'changed', path: '$.b.c[1]', oldValue: 2, newValue: 3 },
      { kind: 'added', path: '$.b.c[2]', newValue: 4 },
      { kind: 'typeChanged', path: '$.d', oldValue: 'x', newValue: 2 },
      { kind: 'removed', path: '$.e', oldValue: null },
      { kind: 'removed', path: '$.removedObj', oldValue: { k: 1 } },
      { kind: 'added', path: '$.f', newValue: true },
      { kind: 'added', path: '$.addedObj', newValue: { k: 2 } },
    ])
    expect(result.summary).toEqual({
      added: 3,
      removed: 2,
      changed: 1,
      typeChanged: 1,
      reordered: 0,
      total: 7,
    })
  })

  it('数组按索引比较长度变化', () => {
    expect(diffJson([1, 2, 3], [1, 2]).changes).toEqual([
      { kind: 'removed', path: '$[2]', oldValue: 3 },
    ])
    expect(diffJson([1], [1, { a: 2 }]).changes).toEqual([
      { kind: 'added', path: '$[1]', newValue: { a: 2 } },
    ])
  })

  it('根值与容器类型变化', () => {
    expect(diffJson(1, '1')).toEqual({
      identical: false,
      changes: [{ kind: 'typeChanged', path: '$', oldValue: 1, newValue: '1' }],
      summary: { added: 0, removed: 0, changed: 0, typeChanged: 1, reordered: 0, total: 1 },
      truncated: false,
    })
    expect(diffJson({ a: 1 }, [1]).changes[0]).toMatchObject({ kind: 'typeChanged', path: '$' })
    expect(diffJson(null, {}).changes[0]).toMatchObject({ kind: 'typeChanged', path: '$' })
  })

  it('特殊键名使用方括号路径', () => {
    const left = { 'a.b': { 'x y': [{ k: 1 }] } }
    const right = { 'a.b': { 'x y': [{ k: 2 }] } }
    expect(diffJson(left, right).changes[0]?.path).toBe('$["a.b"]["x y"][0].k')
  })

  it('关闭忽略键顺序后报告键顺序变化', () => {
    const result = diffJson({ a: 1, b: 2 }, { b: 2, a: 1 }, { ignoreKeyOrder: false })
    expect(result.identical).toBe(false)
    expect(result.changes).toEqual([
      { kind: 'reordered', path: '$', oldValue: ['a', 'b'], newValue: ['b', 'a'] },
    ])
    expect(result.summary.reordered).toBe(1)
  })

  it('关闭忽略键顺序时识别嵌套对象的键顺序变化', () => {
    const result = diffJson(
      { outer: { a: 1, b: { x: 1, y: 2 } } },
      { outer: { b: { y: 2, x: 1 }, a: 1 } },
      { ignoreKeyOrder: false },
    )
    expect(result.changes.map((item) => `${item.kind}:${item.path}`)).toEqual([
      'reordered:$.outer',
      'reordered:$.outer.b',
    ])
  })

  it('增删键不会被误判为键顺序变化', () => {
    const result = diffJson({ a: 1, b: 2 }, { b: 2, c: 3 }, { ignoreKeyOrder: false })
    expect(result.changes.map((item) => item.kind)).toEqual(['removed', 'added'])
  })

  it('超过差异上限时截断并标记', () => {
    const left = Array.from({ length: 10 }, (_, index) => index)
    const right = Array.from({ length: 10 }, (_, index) => index + 100)
    const result = diffJson(left, right, { maxChanges: 3 })
    expect(result.truncated).toBe(true)
    expect(result.identical).toBe(false)
    expect(result.changes).toHaveLength(3)
    expect(result.summary.total).toBe(3)
  })

  it('处理 -0 与 0 视为相等', () => {
    expect(diffJson(-0, 0).identical).toBe(true)
  })
})
