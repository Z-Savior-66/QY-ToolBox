/** 基于 Web Crypto 的随机密码生成 */
export interface PasswordOptions {
  length: number
  upper: boolean
  lower: boolean
  digits: boolean
  symbols: boolean
  excludeSimilar: boolean
  requireEach: boolean
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const LOWER = 'abcdefghijklmnopqrstuvwxyz'
const DIGITS = '0123456789'
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/'
const SIMILAR = new Set(['0', 'O', '1', 'l', 'I'])

function randomInt(max: number): number {
  if (max <= 0) return 0
  const limit = Math.floor(0x100000000 / max) * max
  const buffer = new Uint32Array(1)
  let value = 0
  do {
    crypto.getRandomValues(buffer)
    value = buffer[0]
  } while (value >= limit)
  return value % max
}

function pick(chars: string): string {
  return chars.charAt(randomInt(chars.length))
}

export function passwordCharsets(options: PasswordOptions): string[] {
  const sets: string[] = []
  const filter = (chars: string) =>
    options.excludeSimilar
      ? Array.from(chars)
          .filter((char) => !SIMILAR.has(char))
          .join('')
      : chars
  if (options.upper) sets.push(filter(UPPER))
  if (options.lower) sets.push(filter(LOWER))
  if (options.digits) sets.push(filter(DIGITS))
  if (options.symbols) sets.push(filter(SYMBOLS))
  return sets.filter(Boolean)
}

export function generatePassword(options: PasswordOptions): string {
  const sets = passwordCharsets(options)
  if (!sets.length) return ''
  const all = sets.join('')
  const length = Math.max(1, Math.min(128, Math.round(options.length)))
  const chars: string[] = []

  if (options.requireEach && length >= sets.length) {
    for (const set of sets) chars.push(pick(set))
  }
  while (chars.length < length) chars.push(pick(all))

  // Fisher–Yates 洗牌，避免必选字符集中在开头
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.slice(0, length).join('')
}

export function passwordEntropy(options: PasswordOptions): number {
  const sets = passwordCharsets(options)
  if (!sets.length) return 0
  const pool = new Set(sets.join('')).size
  return Math.round(Math.log2(pool) * Math.max(1, Math.min(128, options.length)))
}

export type PasswordStrength = 'weak' | 'fair' | 'strong' | 'veryStrong'

export function passwordStrength(entropy: number): PasswordStrength {
  if (entropy < 40) return 'weak'
  if (entropy < 60) return 'fair'
  if (entropy < 90) return 'strong'
  return 'veryStrong'
}
