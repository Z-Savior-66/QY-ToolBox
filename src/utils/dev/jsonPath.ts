/** JSONPath 查询：基于 jsonpath-plus，支持过滤表达式、通配符、递归与切片 */
import { JSONPath } from 'jsonpath-plus'

export interface JsonPathMatch {
  path: string
  pointer: string
  value: unknown
}

/**
 * 规范化表达式：省略根时自动补全 `$`，如 `store.book` → `$.store.book`、`[0]` → `$[0]`
 */
export function normalizeJsonPath(expression: string): string {
  const trimmed = expression.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('$') || trimmed.startsWith('@')) return trimmed
  if (trimmed.startsWith('[') || trimmed.startsWith('.')) return `$${trimmed}`
  return `$.${trimmed}`
}

/** 对已解析的 JSON 数据执行 JSONPath 查询；表达式为空时返回空数组 */
export function queryJsonPath(data: unknown, expression: string): JsonPathMatch[] {
  const path = normalizeJsonPath(expression)
  if (!path) return []
  const results = JSONPath({
    path,
    json: data,
    resultType: 'all',
    wrap: true,
    eval: 'safe',
  }) as {
    path: string | string[]
    pointer?: string
    value: unknown
  }[]
  return results.map((item) => ({
    path: typeof item.path === 'string' ? item.path : JSONPath.toPathString(item.path),
    pointer: item.pointer ?? '',
    value: item.value,
  }))
}

/** 把匹配项的值导出为 JSON 数组文本 */
export function stringifyJsonPathResults(matches: JsonPathMatch[], space = 2): string {
  return JSON.stringify(
    matches.map((match) => match.value),
    null,
    space,
  )
}

/** 查询示例数据，供界面一键载入 */
export const JSONPATH_SAMPLE_DATA = {
  store: {
    book: [
      { title: '深入理解计算机系统', author: 'Randal E. Bryant', price: 89, tags: ['计算机', '经典'] },
      { title: 'JavaScript 高级程序设计', author: 'Matt Frisbie', price: 129, tags: ['前端', '编程'] },
      { title: '设计模式', author: 'Erich Gamma', price: 59, tags: ['软件工程'] },
    ],
    bicycle: { color: 'red', price: 399 },
  },
}

export const JSONPATH_SAMPLE_EXPRESSION = '$.store.book[?(@.price < 100)].title'
