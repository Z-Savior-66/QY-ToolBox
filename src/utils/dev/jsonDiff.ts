/** 结构化 JSON 对比：对象按键比较并忽略键顺序，数组按索引比较 */
import { parseJson } from '@/utils/office/json'

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export type JsonDiffKind = 'added' | 'removed' | 'changed' | 'typeChanged' | 'reordered'

export interface JsonDiffChange {
  kind: JsonDiffKind
  path: string
  oldValue?: JsonValue
  newValue?: JsonValue
}

export interface JsonDiffSummary {
  added: number
  removed: number
  changed: number
  typeChanged: number
  reordered: number
  total: number
}

export interface JsonDiffResult {
  identical: boolean
  changes: JsonDiffChange[]
  summary: JsonDiffSummary
  truncated: boolean
}

export interface JsonDiffOptions {
  /** 对象按键比较，不因键顺序不同判为差异；默认开启 */
  ignoreKeyOrder?: boolean
  /** 最多记录的差异数量，超出后停止并标记 truncated */
  maxChanges?: number
}

export type JsonParseResult =
  | { ok: true; value: JsonValue }
  | { ok: false; message: string; line?: number; column?: number; empty?: boolean }

/** 解析 JSON 文本；复用 JSON 工具的解析与错误位置定位，空输入单独标记 */
export function parseJsonText(text: string): JsonParseResult {
  if (!text.trim()) return { ok: false, message: 'EMPTY_INPUT', empty: true }
  const parsed = parseJson(text)
  return parsed.ok ? { ok: true, value: parsed.value as JsonValue } : parsed
}

export type JsonPathSegment = string | number

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/

/** 把路径片段格式化为 JSONPath 风格，如 $.user.items[0]["a.b"] */
export function formatJsonPath(segments: JsonPathSegment[]): string {
  let path = '$'
  for (const segment of segments) {
    if (typeof segment === 'number') path += `[${segment}]`
    else if (IDENTIFIER.test(segment)) path += `.${segment}`
    else path += `[${JSON.stringify(segment)}]`
  }
  return path
}

type JsonType = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object'

function jsonType(value: JsonValue): JsonType {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value as 'boolean' | 'number' | 'string' | 'object'
}

function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key)
}

function deepEqual(left: JsonValue, right: JsonValue): boolean {
  if (left === right) return true
  const leftType = jsonType(left)
  if (leftType !== jsonType(right)) return false
  if (leftType === 'array') {
    const a = left as JsonValue[]
    const b = right as JsonValue[]
    return a.length === b.length && a.every((item, index) => deepEqual(item, b[index]))
  }
  if (leftType === 'object') {
    const a = left as Record<string, JsonValue>
    const b = right as Record<string, JsonValue>
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    return keys.every((key) => hasOwn(b, key) && deepEqual(a[key], b[key]))
  }
  return false
}

/** 比较两份已解析的 JSON，返回差异列表与统计 */
export function diffJson(
  left: JsonValue,
  right: JsonValue,
  options: JsonDiffOptions = {},
): JsonDiffResult {
  const ignoreKeyOrder = options.ignoreKeyOrder ?? true
  const maxChanges = Math.max(1, options.maxChanges ?? 5000)
  const changes: JsonDiffChange[] = []
  let truncated = false

  function push(change: JsonDiffChange): void {
    if (changes.length >= maxChanges) {
      truncated = true
      return
    }
    changes.push(change)
  }

  function checkKeyOrder(
    leftObj: Record<string, JsonValue>,
    rightObj: Record<string, JsonValue>,
    segments: JsonPathSegment[],
  ): void {
    const oldKeys = Object.keys(leftObj)
    const newKeys = Object.keys(rightObj)
    const oldCommon = oldKeys.filter((key) => hasOwn(rightObj, key))
    const newCommon = newKeys.filter((key) => hasOwn(leftObj, key))
    const sameOrder =
      oldCommon.length === newCommon.length && oldCommon.every((key, index) => key === newCommon[index])
    if (!sameOrder) {
      push({ kind: 'reordered', path: formatJsonPath(segments), oldValue: oldKeys, newValue: newKeys })
    }
  }

  function walk(a: JsonValue, b: JsonValue, segments: JsonPathSegment[]): void {
    if (truncated) return
    const aType = jsonType(a)
    const bType = jsonType(b)

    if (
      aType === bType &&
      (aType === 'null' || aType === 'boolean' || aType === 'number' || aType === 'string')
    ) {
      if (a !== b) push({ kind: 'changed', path: formatJsonPath(segments), oldValue: a, newValue: b })
      return
    }

    if (aType === 'array' && bType === 'array') {
      const leftItems = a as JsonValue[]
      const rightItems = b as JsonValue[]
      const max = Math.max(leftItems.length, rightItems.length)
      for (let index = 0; index < max; index += 1) {
        if (truncated) return
        const childSegments = [...segments, index]
        if (index >= leftItems.length) {
          push({ kind: 'added', path: formatJsonPath(childSegments), newValue: rightItems[index] })
        } else if (index >= rightItems.length) {
          push({ kind: 'removed', path: formatJsonPath(childSegments), oldValue: leftItems[index] })
        } else {
          walk(leftItems[index], rightItems[index], childSegments)
        }
      }
      return
    }

    if (aType === 'object' && bType === 'object') {
      const leftObj = a as Record<string, JsonValue>
      const rightObj = b as Record<string, JsonValue>
      if (!ignoreKeyOrder) checkKeyOrder(leftObj, rightObj, segments)
      for (const key of Object.keys(leftObj)) {
        if (truncated) return
        const childSegments = [...segments, key]
        if (!hasOwn(rightObj, key)) {
          push({ kind: 'removed', path: formatJsonPath(childSegments), oldValue: leftObj[key] })
        } else {
          walk(leftObj[key], rightObj[key], childSegments)
        }
      }
      for (const key of Object.keys(rightObj)) {
        if (truncated) return
        if (!hasOwn(leftObj, key)) {
          push({
            kind: 'added',
            path: formatJsonPath([...segments, key]),
            newValue: rightObj[key],
          })
        }
      }
      return
    }

    push({ kind: 'typeChanged', path: formatJsonPath(segments), oldValue: a, newValue: b })
  }

  // 忽略键顺序且深度相等时无需遍历；否则逐步比较以便发现值或顺序差异
  if (!(ignoreKeyOrder && deepEqual(left, right))) walk(left, right, [])

  const summary: JsonDiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    typeChanged: 0,
    reordered: 0,
    total: changes.length,
  }
  for (const change of changes) summary[change.kind] += 1

  return {
    identical: changes.length === 0 && !truncated,
    changes,
    summary,
    truncated,
  }
}
