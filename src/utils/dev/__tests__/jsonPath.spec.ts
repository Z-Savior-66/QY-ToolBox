import { describe, expect, it } from 'vitest'
import {
  JSONPATH_SAMPLE_DATA,
  JSONPATH_SAMPLE_EXPRESSION,
  normalizeJsonPath,
  queryJsonPath,
  stringifyJsonPathResults,
} from '@/utils/dev/jsonPath'

describe('normalizeJsonPath', () => {
  it('缺少根时自动补全 $', () => {
    expect(normalizeJsonPath('store.book')).toBe('$.store.book')
    expect(normalizeJsonPath('  [0]  ')).toBe('$[0]')
    expect(normalizeJsonPath('.store')).toBe('$.store')
    expect(normalizeJsonPath('..price')).toBe('$..price')
  })

  it('保留已有根或当前节点', () => {
    expect(normalizeJsonPath('$')).toBe('$')
    expect(normalizeJsonPath('$.store.book')).toBe('$.store.book')
    expect(normalizeJsonPath('@.price')).toBe('@.price')
  })

  it('空表达式返回空字符串', () => {
    expect(normalizeJsonPath('   ')).toBe('')
  })
})

describe('queryJsonPath', () => {
  it('过滤表达式筛选数组并返回路径与值', () => {
    const matches = queryJsonPath(JSONPATH_SAMPLE_DATA, JSONPATH_SAMPLE_EXPRESSION)
    expect(matches).toEqual([
      {
        path: "$['store']['book'][0]['title']",
        pointer: '/store/book/0/title',
        value: '深入理解计算机系统',
      },
      {
        path: "$['store']['book'][2]['title']",
        pointer: '/store/book/2/title',
        value: '设计模式',
      },
    ])
  })

  it('支持通配符、递归与切片', () => {
    const prices = queryJsonPath(JSONPATH_SAMPLE_DATA, '$..price')
    expect(prices.map((item) => item.value)).toEqual([89, 129, 59, 399])
    const titles = queryJsonPath(JSONPATH_SAMPLE_DATA, 'store.book[*].title')
    expect(titles).toHaveLength(3)
    const sliced = queryJsonPath(JSONPATH_SAMPLE_DATA, '$.store.book[0:2]')
    expect(sliced.map((item) => item.value)).toHaveLength(2)
  })

  it('支持负向切片、联合与括号属性名', () => {
    const data = { 'a.b': [{ x: 1 }, { x: 2 }, { x: 3 }], other: true }
    expect(queryJsonPath(data, "$['a.b'][-1:].x").map((item) => item.value)).toEqual([3])
    expect(queryJsonPath(data, "$['a.b'][0,2].x").map((item) => item.value)).toEqual([1, 3])
    expect(queryJsonPath(data, '$["a.b"][1].x').map((item) => item.value)).toEqual([2])
  })

  it('支持过滤表达式中的逻辑与比较', () => {
    const data = {
      items: [
        { name: 'a', price: 5, stock: 1 },
        { name: 'b', price: 15, stock: 1 },
        { name: 'c', price: 5, stock: 0 },
      ],
    }
    const matches = queryJsonPath(data, '$.items[?(@.price < 10 && @.stock > 0)].name')
    expect(matches.map((item) => item.value)).toEqual(['a'])
  })

  it('根表达式返回整个文档', () => {
    expect(queryJsonPath({ a: 1 }, '$')).toEqual([
      { path: '$', pointer: '', value: { a: 1 } },
    ])
  })

  it('无匹配时返回空数组', () => {
    expect(queryJsonPath(JSONPATH_SAMPLE_DATA, '$.store.book[?(@.price > 1000)]')).toEqual([])
    expect(queryJsonPath(JSONPATH_SAMPLE_DATA, '')).toEqual([])
  })

  it('非法表达式抛出错误', () => {
    expect(() => queryJsonPath({ a: 1 }, '$[?(@.a <)]')).toThrow()
  })
})

describe('stringifyJsonPathResults', () => {
  it('把匹配值导出为 JSON 数组', () => {
    const matches = queryJsonPath(JSONPATH_SAMPLE_DATA, '$.store.book[0:2].title')
    expect(stringifyJsonPathResults(matches)).toBe(
      '[\n  "深入理解计算机系统",\n  "JavaScript 高级程序设计"\n]',
    )
    expect(stringifyJsonPathResults([], 0)).toBe('[]')
  })
})
