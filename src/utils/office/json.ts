/** JSON 校验、格式化与键名排序 */
export type JsonParseResult =
  | { ok: true; value: unknown }
  | { ok: false; message: string; line?: number; column?: number }

export function parseJson(text: string): JsonParseResult {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const positionMatch = /position (\d+)/i.exec(message)
    const lineColumnMatch = /line (\d+) column (\d+)/i.exec(message)
    if (lineColumnMatch) {
      return {
        ok: false,
        message,
        line: Number(lineColumnMatch[1]),
        column: Number(lineColumnMatch[2]),
      }
    }
    if (positionMatch) {
      const position = Number(positionMatch[1])
      const before = text.slice(0, position)
      const line = before.split('\n').length
      const column = position - before.lastIndexOf('\n')
      return { ok: false, message, line, column }
    }
    // 部分 V8 版本只给出错误 token，不带位置信息
    const tokenMatch = /unexpected token '(.+?)'/i.exec(message)
    if (tokenMatch) {
      const offset = findTokenOutsideStrings(text, tokenMatch[1])
      if (offset >= 0) {
        const before = text.slice(0, offset)
        return {
          ok: false,
          message,
          line: before.split('\n').length,
          column: offset - before.lastIndexOf('\n'),
        }
      }
    }
    return { ok: false, message }
  }
}

/** 跳过字符串内部，定位第一个出现在结构中的错误 token */
function findTokenOutsideStrings(text: string, token: string): number {
  let inString = false
  let escaped = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (text.startsWith(token, index)) return index
  }
  return -1
}

export function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeys)
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
      result[key] = sortJsonKeys((value as Record<string, unknown>)[key])
    }
    return result
  }
  return value
}

export function stringifyJson(value: unknown, indent: number, sortKeys = false): string {
  return JSON.stringify(sortKeys ? sortJsonKeys(value) : value, null, indent)
}

export function jsonValueType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}
