/** 任意进制整数转换（BigInt，支持 2–36 进制与负数） */

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

export function isValidBase(base: number): boolean {
  return Number.isInteger(base) && base >= 2 && base <= 36
}

/** 字符在指定进制下的数值；不合法时返回 -1 */
function digitValue(char: string, base: number): number {
  const value = DIGITS.indexOf(char.toLowerCase())
  return value >= 0 && value < base ? value : -1
}

export interface RadixParseResult {
  value: bigint | null
  invalidChar?: string
}

export function parseRadixValue(input: string, base: number): RadixParseResult {
  const text = input.trim().replace(/[\s_]/g, '')
  if (!text) return { value: null }

  let rest = text
  let negative = false
  if (rest[0] === '+' || rest[0] === '-') {
    negative = rest[0] === '-'
    rest = rest.slice(1)
  }
  if (!rest) return { value: null }

  // 允许常见前缀，仅当其与进制一致时剥离
  const prefix = rest.slice(0, 2).toLowerCase()
  if (base === 16 && prefix === '0x') rest = rest.slice(2)
  else if (base === 8 && prefix === '0o') rest = rest.slice(2)
  else if (base === 2 && prefix === '0b') rest = rest.slice(2)
  else if (base === 10 && prefix === '0d') rest = rest.slice(2)
  if (!rest) return { value: null }

  let value = 0n
  for (const char of rest) {
    const digit = digitValue(char, base)
    if (digit < 0) return { value: null, invalidChar: char }
    value = value * BigInt(base) + BigInt(digit)
  }
  return { value: negative ? -value : value }
}

export function toRadixString(value: bigint, base: number, uppercase = false): string {
  if (value === 0n) return '0'
  const negative = value < 0n
  let rest = negative ? -value : value
  let result = ''
  while (rest > 0n) {
    result = DIGITS[Number(rest % BigInt(base))] + result
    rest /= BigInt(base)
  }
  if (uppercase) result = result.toUpperCase()
  return negative ? `-${result}` : result
}

/** 输入校验结果，便于界面给出针对性提示 */
export type RadixIssue = 'empty' | 'invalidBase' | 'invalidChar' | null

export interface RadixConversion {
  value: string
  issue: RadixIssue
  invalidChar?: string
}

export function convertRadix(input: string, fromBase: number, toBase: number): RadixConversion {
  if (!isValidBase(fromBase) || !isValidBase(toBase)) {
    return { value: '', issue: 'invalidBase' }
  }
  if (!input.trim()) return { value: '', issue: 'empty' }
  const parsed = parseRadixValue(input, fromBase)
  if (parsed.value === null) {
    return {
      value: '',
      issue: parsed.invalidChar ? 'invalidChar' : 'empty',
      invalidChar: parsed.invalidChar,
    }
  }
  return { value: toRadixString(parsed.value, toBase), issue: null }
}
