/**
 * 各平台解析共用的类型、错误与文本工具。
 */

export type ExtractErrorCode =
  | 'INVALID_LINK'
  | 'UNSUPPORTED_URL'
  | 'RATE_LIMITED'
  | 'PARSE_FAILED'
  | 'RESTRICTED'

export class ExtractError extends Error {
  code: ExtractErrorCode

  constructor(message: string, code: ExtractErrorCode = 'PARSE_FAILED') {
    super(message)
    this.name = 'ExtractError'
    this.code = code
  }
}

export interface RawImage {
  url: string
  live_photo_url?: string
  ext?: string
}

/** 各平台解析器统一返回的原始媒体信息 */
export interface ParsedMedia {
  /** 规范化后的作品页地址，作为结果来源链接 */
  canonicalUrl: string
  title: string
  video_url: string
  music_url: string
  cover_url: string
  /** 直链媒体没有扩展名时，由解析器给出实际扩展名 */
  video_ext?: string
  music_ext?: string
  cover_ext?: string
  images: RawImage[]
  author: {
    uid: string
    name: string
    avatar: string
  }
  /** 媒体代理请求上游时使用的 Referer，空字符串表示不携带 */
  referer: string
}

export const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'

const URL_PATTERN = /https?:\/\/[^\s"'<>]+/i
const BARE_URL_PATTERN = /(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s"'<>]+/i

/** 从分享文案中提取第一个链接，兼容省略协议头的写法 */
export function extractUrl(input: string): URL {
  const text = String(input || '')
  const match = text.match(URL_PATTERN)
  const raw = match ? match[0] : (text.match(BARE_URL_PATTERN)?.[0] ?? '')
  if (!raw) throw new ExtractError('没有找到有效的链接', 'INVALID_LINK')

  const cleaned = raw.replace(/[),.;，。；、）]+$/u, '')
  try {
    return new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`)
  } catch {
    throw new ExtractError('请输入有效的分享链接', 'INVALID_LINK')
  }
}

export function matchHost(hostname: string, domains: string[]): boolean {
  const host = hostname.toLowerCase()
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

/** 拒绝本地地址与私有网段，避免通用直链被用于探测内网 */
export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number)
    if (parts.some((part) => part > 255)) return true
    const [a, b] = parts
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  // IPv6 字面量一律拒绝
  return host.includes(':')
}

export function pickUrl(list: unknown): string {
  if (!Array.isArray(list)) return ''
  const urls = list.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  )
  return urls.find((item) => !item.includes('.webp')) || urls[0] || ''
}

/** 补全 // 开头的协议相对地址 */
export function normalizeUrl(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.startsWith('//') ? `https:${text}` : text
}

/** 去掉 HTML 标签与常见实体，用于微博正文 */
export function stripHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 从 start 位置取出一个完整 JSON 值（对象或数组）。
 * 页面里的初始化数据可能夹带 undefined 等非 JSON 内容，无法直接用正则截取。
 */
export function takeJsonValue(text: string, start: number): string {
  const open = text[start]
  if (open !== '{' && open !== '[') return ''
  const close = open === '{' ? '}' : ']'
  let depth = 0
  let inString = false
  let escaped = false

  for (let index = start; index < text.length; index += 1) {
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
    if (char === open) depth += 1
    else if (char === close) {
      depth -= 1
      if (depth === 0) return text.slice(start, index + 1)
    }
  }
  return ''
}
