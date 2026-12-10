/** 开发工具的纯函数封装；较大的依赖按需加载，避免进入首屏包 */
import { jwtDecode } from 'jwt-decode'
import { loadForge } from './forge'

export function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padding = base64.length % 4
  const padded = padding ? base64 + '='.repeat(4 - padding) : base64
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export interface DecodedJwt {
  header: Record<string, unknown>
  payload: Record<string, unknown>
}

export function decodeJwtToken(token: string): DecodedJwt {
  const clean = token.trim()
  if (!clean) throw new Error('EMPTY_TOKEN')
  const payload = jwtDecode<Record<string, unknown>>(clean)
  const [headerSegment] = clean.split('.')
  const header = headerSegment
    ? (JSON.parse(decodeBase64Url(headerSegment)) as Record<string, unknown>)
    : {}
  return { header, payload }
}

export type JwtAlgorithm = 'HS256' | 'HS384' | 'HS512' | 'RS256' | 'RS384' | 'RS512'

export interface JwtSignOptions {
  algorithm: JwtAlgorithm
  secret?: string
  privateKey?: string
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlFromText(text: string): string {
  return base64UrlFromBytes(new TextEncoder().encode(text))
}

/** 使用 HMAC 或 RSA 私钥签发 JWT；RSA 私钥支持 PKCS#1 与 PKCS#8 PEM */
export async function signJwt(
  payload: Record<string, unknown>,
  options: JwtSignOptions,
): Promise<string> {
  const header = { alg: options.algorithm, typ: 'JWT' }
  const signingInput = `${base64UrlFromText(JSON.stringify(header))}.${base64UrlFromText(
    JSON.stringify(payload),
  )}`

  if (options.algorithm.startsWith('HS')) {
    if (!options.secret) throw new Error('SECRET_REQUIRED')
    const hash =
      options.algorithm === 'HS384'
        ? 'SHA-384'
        : options.algorithm === 'HS512'
          ? 'SHA-512'
          : 'SHA-256'
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(options.secret),
      { name: 'HMAC', hash },
      false,
      ['sign'],
    )
    const signature = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)),
    )
    return `${signingInput}.${base64UrlFromBytes(signature)}`
  }

  if (!options.privateKey) throw new Error('KEY_REQUIRED')
  const forge = await loadForge()
  const privateKey = forge.pki.privateKeyFromPem(options.privateKey)
  const digest =
    options.algorithm === 'RS384'
      ? forge.md.sha384.create()
      : options.algorithm === 'RS512'
        ? forge.md.sha512.create()
        : forge.md.sha256.create()
  digest.update(signingInput, 'utf8')
  const signature = privateKey.sign(digest)
  return `${signingInput}.${forge.util
    .encode64(signature)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`
}

export interface RegexMatchItem {
  index: number
  text: string
  groups: string[]
}

export interface RegexResult {
  matches: RegexMatchItem[]
  truncated: boolean
}

/** 强制全局匹配，最多收集 500 处，避免极端表达式卡住页面 */
export function runRegex(pattern: string, flags: string, input: string): RegexResult {
  const normalizedFlags = flags.includes('g') ? flags : `${flags}g`
  const regex = new RegExp(pattern, normalizedFlags)
  const matches: RegexMatchItem[] = []
  let truncated = false
  let match: RegExpExecArray | null
  while ((match = regex.exec(input)) !== null) {
    matches.push({
      index: match.index,
      text: match[0],
      groups: match.slice(1).map((group) => group ?? ''),
    })
    if (matches.length >= 500) {
      truncated = true
      break
    }
    if (match[0].length === 0) regex.lastIndex += 1
  }
  return { matches, truncated }
}

export function generateUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export async function generateUlid(): Promise<string> {
  const { ulid } = await import('ulid')
  return ulid()
}

export type HmacAlgorithm = 'sha1' | 'sha256' | 'sha512'

export interface HmacResult {
  hex: string
  base64: string
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export async function computeHmac(
  message: string,
  key: string,
  algorithm: HmacAlgorithm,
): Promise<HmacResult> {
  const [hmacModule, utilsModule, hash] = await Promise.all([
    import('@noble/hashes/hmac.js'),
    import('@noble/hashes/utils.js'),
    algorithm === 'sha1'
      ? import('@noble/hashes/legacy.js').then((module) => module.sha1)
      : algorithm === 'sha512'
        ? import('@noble/hashes/sha2.js').then((module) => module.sha512)
        : import('@noble/hashes/sha2.js').then((module) => module.sha256),
  ])
  const digest = hmacModule.hmac(
    hash,
    utilsModule.utf8ToBytes(key),
    utilsModule.utf8ToBytes(message),
  )
  return { hex: utilsModule.bytesToHex(digest), base64: bytesToBase64(digest) }
}

export type StructuredFeature = 'yamlJson' | 'xmlJson' | 'tomlJson'
export type StructuredDirection = 'toJson' | 'fromJson'

export async function convertStructured(
  feature: StructuredFeature,
  direction: StructuredDirection,
  input: string,
): Promise<string> {
  if (feature === 'yamlJson') {
    const YAML = await import('yaml')
    return direction === 'toJson'
      ? JSON.stringify(YAML.parse(input), null, 2)
      : YAML.stringify(JSON.parse(input))
  }
  if (feature === 'xmlJson') {
    const { XMLBuilder, XMLParser } = await import('fast-xml-parser')
    if (direction === 'toJson') {
      const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: '@_',
        textNodeName: '#text',
        trimValues: true,
        parseTagValue: true,
      })
      return JSON.stringify(parser.parse(input), null, 2)
    }
    const builder = new XMLBuilder({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      format: true,
      indentBy: '  ',
    })
    return builder.build(JSON.parse(input))
  }
  const TOML = await import('smol-toml')
  return direction === 'toJson'
    ? JSON.stringify(TOML.parse(input), null, 2)
    : TOML.stringify(JSON.parse(input))
}

export type SqlDialect = 'sql' | 'mysql' | 'postgresql' | 'sqlite' | 'transactsql'

export async function formatSqlText(input: string, dialect: SqlDialect): Promise<string> {
  const { format } = await import('sql-formatter')
  return format(input, {
    language: dialect,
    keywordCase: 'upper',
    tabWidth: 2,
    linesBetweenQueries: 2,
  })
}

export interface CronAnalysis {
  description: string
  nextRuns: string[]
}

export async function analyzeCron(
  expression: string,
  locale: 'zh' | 'en',
): Promise<CronAnalysis> {
  const [cronstrue, cronParser] = await Promise.all([
    import('cronstrue/i18n'),
    import('cron-parser'),
  ])
  const description = cronstrue.toString(expression, {
    locale: locale === 'zh' ? 'zh_CN' : 'en',
    use24HourTimeFormat: true,
    throwExceptionOnParseError: true,
  })
  const interval = cronParser.CronExpressionParser.parse(expression)
  const nextRuns: string[] = []
  for (let index = 0; index < 5; index++) {
    nextRuns.push(interval.next().toDate().toLocaleString(locale === 'zh' ? 'zh-CN' : 'en'))
  }
  return { description, nextRuns }
}

export interface ColorConversion {
  hex: string
  rgb: string
  hsl: string
  css: string
}

export async function convertColor(input: string): Promise<ColorConversion> {
  const culori = await import('culori')
  const parsed = culori.parse(input.trim())
  if (!parsed) throw new Error('INVALID_COLOR')
  const hasAlpha = typeof parsed.alpha === 'number' && parsed.alpha < 1
  const rgb = culori.formatRgb(parsed)
  return {
    hex: hasAlpha ? culori.formatHex8(parsed) : culori.formatHex(parsed),
    rgb,
    hsl: culori.formatHsl(parsed),
    css: rgb,
  }
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  }
}
