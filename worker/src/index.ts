/**
 * 清砚工具箱视频解析 Worker
 *
 * 线上版支持抖音、快手、B 站、小红书、微博的公开内容，以及直链媒体。
 * Worker 负责：
 * - 校验来源与请求体
 * - 按链接域名分发到各平台解析器
 * - 生成带 HMAC 签名的媒体代理地址，供浏览器预览与下载
 *
 * 部署到 Cloudflare Workers 前必须配置 MEDIA_SIGNING_KEY，否则媒体代理不可用。
 */

import { isBilibiliHost, parseBilibili } from './bilibili'
import { parseDouyin, isDouyinHost } from './douyin'
import { parseGeneric } from './generic'
import { isKuaishouHost, parseKuaishou } from './kuaishou'
import {
  ExtractError,
  extractUrl,
  isBlockedHost,
  MOBILE_UA,
  type ParsedMedia,
} from './shared'
import { isWeiboHost, parseWeibo } from './weibo'
import { isXiaohongshuHost, parseXiaohongshu } from './xiaohongshu'

export interface Env {
  MEDIA_SIGNING_KEY?: string
  ALLOWED_ORIGINS?: string
  /** Resend API Key，用于发送反馈邮件 */
  RESEND_API_KEY?: string
  /** 反馈邮件收件地址 */
  FEEDBACK_TO?: string
  /** 反馈邮件发件人；默认使用 Resend 测试发件地址 */
  FEEDBACK_FROM?: string
}

type PlatformKey =
  | 'douyin'
  | 'kuaishou'
  | 'bilibili'
  | 'xiaohongshu'
  | 'weibo'
  | 'generic'

interface MediaPayload {
  u: string
  f: string
  e: number
  /** 媒体请求需要的 Referer，缺省表示不携带 */
  r?: string
  /** 通用直链媒体：允许任意公网主机 */
  g?: boolean
}

interface MediaAsset {
  directUrl: string
  mediaUrl: string
  downloadUrl: string
  filename: string
}

interface ExtractImage extends MediaAsset {
  live: MediaAsset | null
}

interface ExtractResult {
  platform: string
  platformLabel: string
  sourceUrl: string
  title: string
  author: {
    uid: string
    name: string
    avatar: string
  }
  video: MediaAsset | null
  music: MediaAsset | null
  cover: MediaAsset | null
  images: ExtractImage[]
  parsedAt: number
}

const SERVICE_NAME = 'qingyan-video-extract-worker'
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000
const MAX_BODY_BYTES = 16 * 1024
const MAX_INPUT_LENGTH = 4000
const MAX_FEEDBACK_BYTES = 8 * 1024
const MAX_FEEDBACK_LENGTH = 1000
const FEEDBACK_SUBJECT = '清砚工具箱 · 新建议'
const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const DEFAULT_FEEDBACK_FROM = '清砚工具箱 <onboarding@resend.dev>'
const DEFAULT_ALLOWED_ORIGINS = ['https://z-savior-66.github.io']

const PLATFORM_LABELS: Record<PlatformKey, string> = {
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: '哔哩哔哩',
  xiaohongshu: '小红书',
  weibo: '微博',
  generic: '通用链接',
}

const MEDIA_HOST_SUFFIXES = [
  // 抖音
  'douyin.com',
  'iesdouyin.com',
  'douyinpic.com',
  'douyinvod.com',
  'douyinstatic.com',
  'douyincdn.com',
  'byteimg.com',
  'bytecdn.cn',
  'bytednsdoc.com',
  'bytedance.com',
  'pstatp.com',
  'snssdk.com',
  'amemv.com',
  'zjcdn.com',
  'volccdn.com',
  'ibytedtos.com',
  'bytegoofy.com',
  // 哔哩哔哩
  'bilibili.com',
  'bilivideo.com',
  'bilivideo.cn',
  'hdslb.com',
  'biliimg.com',
  // 快手
  'kuaishou.com',
  'gifshow.com',
  'chenzhongtech.com',
  'kwimgs.com',
  'yximgs.com',
  'kwaicdn.com',
  // 小红书
  'xiaohongshu.com',
  'xhscdn.com',
  'xhsimg.com',
  // 微博
  'weibo.com',
  'weibo.cn',
  'weibocdn.com',
  'sinaimg.cn',
  'sina.com.cn',
]
const MEDIA_EXTENSIONS = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.flv',
  '.mp3',
  '.m4a',
  '.aac',
  '.wav',
  '.flac',
  '.ogg',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.bmp',
])

let cachedHmac: { secret: string; key: Promise<CryptoKey> } | null = null

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function utf8ToBase64Url(value: string): string {
  return bytesToBase64Url(new TextEncoder().encode(value))
}

function base64UrlToUtf8(value: string): string {
  return new TextDecoder().decode(base64UrlToBytes(value))
}

function hmacKey(secret: string): Promise<CryptoKey> {
  if (cachedHmac?.secret === secret) return cachedHmac.key
  const key = crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
  cachedHmac = { secret, key }
  return key
}

async function signToken(payload: MediaPayload, secret: string): Promise<string> {
  const encoded = utf8ToBase64Url(JSON.stringify(payload))
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    new TextEncoder().encode(encoded),
  )
  return `${encoded}.${bytesToBase64Url(new Uint8Array(signature))}`
}

async function verifyToken(token: string, secret: string): Promise<MediaPayload | null> {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, signature] = parts

  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      base64UrlToBytes(signature),
      new TextEncoder().encode(encoded),
    )
    if (!valid) return null

    const payload = JSON.parse(base64UrlToUtf8(encoded)) as Partial<MediaPayload>
    if (
      typeof payload.u !== 'string' ||
      typeof payload.f !== 'string' ||
      typeof payload.e !== 'number'
    ) {
      return null
    }
    if (payload.r !== undefined && typeof payload.r !== 'string') return null
    if (payload.g !== undefined && typeof payload.g !== 'boolean') return null
    if (payload.e * 1000 <= Date.now()) return null
    return { u: payload.u, f: payload.f, e: payload.e, r: payload.r, g: payload.g }
  } catch {
    return null
  }
}

function sanitizeFileName(name: string, fallback = '媒体'): string {
  const cleaned = String(name || '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
  return (cleaned || fallback).slice(0, 120)
}

function extensionFromUrl(rawUrl: string, fallback: string): string {
  try {
    const pathname = new URL(rawUrl).pathname
    const dot = pathname.lastIndexOf('.')
    if (dot > pathname.lastIndexOf('/')) {
      const ext = pathname.slice(dot).toLowerCase()
      if (MEDIA_EXTENSIONS.has(ext)) return ext
    }
  } catch {
    // 使用默认扩展名
  }
  return fallback
}

/**
 * B 站部分视频（如超长分 P）会把播放地址下发到 Akamai 镜像 upos-*.akamaized.net，
 * 该域名同时承载其他站点资源，因此只放行 upos- 前缀的主机。
 */
const BILIBILI_AKAMAI_HOST = /^upos-[a-z0-9-]+\.akamaized\.net$/

function mediaUrlAllowed(rawUrl: string, allowGeneric: boolean): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    if (allowGeneric) return !isBlockedHost(parsed.hostname)
    const host = parsed.hostname.toLowerCase()
    if (BILIBILI_AKAMAI_HOST.test(host)) return true
    return MEDIA_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    )
  } catch {
    return false
  }
}

function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

function guessContentType(filename: string): string {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase()
  const types: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.flv': 'video/x-flv',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.wav': 'audio/wav',
    '.flac': 'audio/flac',
    '.ogg': 'audio/ogg',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
    '.bmp': 'image/bmp',
  }
  return types[ext] || 'application/octet-stream'
}

async function registerMedia(
  base: string,
  secret: string,
  rawUrl: string,
  filename: string,
  options: { referer?: string; generic?: boolean } = {},
): Promise<MediaAsset | null> {
  if (!rawUrl) return null
  const safeName = sanitizeFileName(filename)
  const payload: MediaPayload = {
    u: rawUrl,
    f: safeName,
    e: Math.floor((Date.now() + TOKEN_TTL_MS) / 1000),
  }
  if (options.referer) payload.r = options.referer
  if (options.generic) payload.g = true

  const token = await signToken(payload, secret)
  return {
    directUrl: rawUrl,
    mediaUrl: `${base}/media/${token}`,
    downloadUrl: `${base}/download/${token}`,
    filename: safeName,
  }
}

async function normalizeResult(
  raw: ParsedMedia,
  platform: PlatformKey,
  base: string,
  secret: string,
): Promise<ExtractResult> {
  const platformLabel = PLATFORM_LABELS[platform]
  const title = raw.title.trim() || `${platformLabel}视频`
  const baseName = sanitizeFileName(title, platformLabel)
  const mediaOptions = {
    referer: raw.referer || undefined,
    generic: platform === 'generic',
  }

  const images: ExtractImage[] = []
  for (let index = 0; index < raw.images.length; index += 1) {
    const image = raw.images[index]
    const ext = image.ext || extensionFromUrl(image.url, '.jpg')
    const asset = await registerMedia(
      base,
      secret,
      image.url,
      `${String(index + 1).padStart(2, '0')}${ext}`,
      mediaOptions,
    )
    if (!asset) continue
    const live = image.live_photo_url
      ? await registerMedia(
          base,
          secret,
          image.live_photo_url,
          `${String(index + 1).padStart(2, '0')}-live${extensionFromUrl(image.live_photo_url, '.mp4')}`,
          mediaOptions,
        )
      : null
    images.push({ ...asset, live })
  }

  const video = raw.video_url
    ? await registerMedia(
        base,
        secret,
        raw.video_url,
        `${baseName}${raw.video_ext || extensionFromUrl(raw.video_url, '.mp4')}`,
        mediaOptions,
      )
    : null
  const music = raw.music_url
    ? await registerMedia(
        base,
        secret,
        raw.music_url,
        `${baseName}${raw.music_ext || extensionFromUrl(raw.music_url, '.mp3')}`,
        mediaOptions,
      )
    : null
  const cover = raw.cover_url
    ? await registerMedia(
        base,
        secret,
        raw.cover_url,
        `${baseName}-封面${raw.cover_ext || extensionFromUrl(raw.cover_url, '.jpg')}`,
        mediaOptions,
      )
    : null

  if (!video && !music && images.length === 0) {
    throw new ExtractError('未解析到可下载的视频、音频或图片')
  }

  return {
    platform,
    platformLabel,
    sourceUrl: raw.canonicalUrl,
    title,
    author: raw.author,
    video,
    music,
    cover,
    images,
    parsedAt: Date.now(),
  }
}

function detectPlatform(hostname: string): PlatformKey {
  if (isDouyinHost(hostname)) return 'douyin'
  if (isKuaishouHost(hostname)) return 'kuaishou'
  if (isBilibiliHost(hostname)) return 'bilibili'
  if (isXiaohongshuHost(hostname)) return 'xiaohongshu'
  if (isWeiboHost(hostname)) return 'weibo'
  return 'generic'
}

async function parseByPlatform(
  platform: PlatformKey,
  input: string,
  target: URL,
): Promise<ParsedMedia> {
  if (platform === 'douyin') {
    const raw = await parseDouyin(input)
    return {
      canonicalUrl: raw.awemeId
        ? `https://www.douyin.com/${raw.images.length ? 'note' : 'video'}/${raw.awemeId}`
        : target.toString(),
      title: raw.title,
      video_url: raw.video_url,
      music_url: raw.music_url,
      cover_url: raw.cover_url,
      images: raw.images,
      author: raw.author,
      referer: 'https://www.douyin.com/',
    }
  }
  if (platform === 'kuaishou') return parseKuaishou(input)
  if (platform === 'bilibili') return parseBilibili(input)
  if (platform === 'xiaohongshu') return parseXiaohongshu(input)
  if (platform === 'weibo') return parseWeibo(input)
  return parseGeneric(input)
}

function isAllowedOrigin(origin: string | null, env: Env): boolean {
  if (!origin) return true
  if (DEFAULT_ALLOWED_ORIGINS.includes(origin)) return true

  const extras = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (extras.includes(origin)) return true

  try {
    const parsed = new URL(origin)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '::1' ||
        parsed.hostname === '[::1]')
    )
  } catch {
    return false
  }
}

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
  }
  if (!origin) return headers
  return {
    ...headers,
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
    'Access-Control-Expose-Headers':
      'Content-Length, Content-Range, Content-Disposition, Accept-Ranges, ETag, Last-Modified',
    'Access-Control-Max-Age': '86400',
  }
}

function jsonResponse(
  data: unknown,
  status: number,
  origin: string | null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  })
}

function errorResponse(
  message: string,
  code: string,
  status: number,
  origin: string | null,
): Response {
  return jsonResponse({ ok: false, error: { code, message } }, status, origin)
}

async function readJsonBody(request: Request): Promise<{ url?: unknown }> {
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > MAX_BODY_BYTES) {
    throw new ExtractError('请求内容过大', 'INVALID_LINK')
  }
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) {
    throw new ExtractError('请求内容过大', 'INVALID_LINK')
  }
  try {
    return JSON.parse(text || '{}') as { url?: unknown }
  } catch {
    throw new ExtractError('请求格式无效', 'INVALID_LINK')
  }
}

interface FeedbackBody {
  message?: unknown
  locale?: unknown
  page?: unknown
  /** 选填的联系邮箱，便于回复 */
  contact?: unknown
  /** 蜜罐字段，正常用户不会填写 */
  website?: unknown
}

/** 反馈邮件正文；按北京时间记录，便于回溯 */
function buildFeedbackText(
  message: string,
  locale: string,
  page: string,
  contact: string,
): string {
  const receivedAt = new Date(Date.now() + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ')
  return [
    message,
    '',
    '---',
    `语言：${locale}`,
    ...(page ? [`页面：${page}`] : []),
    ...(contact ? [`联系邮箱：${contact}`] : []),
    `时间：${receivedAt}（北京时间）`,
  ].join('\n')
}

/** 反馈接口：校验后通过 Resend 转发到站点维护者邮箱 */
async function handleFeedback(
  request: Request,
  env: Env,
  origin: string | null,
): Promise<Response> {
  const apiKey = env.RESEND_API_KEY?.trim()
  const to = env.FEEDBACK_TO?.trim()
  if (!apiKey || !to) {
    return errorResponse('反馈服务尚未完成配置，请稍后重试', 'SERVICE_MISCONFIGURED', 503, origin)
  }

  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > MAX_FEEDBACK_BYTES) {
    return errorResponse('请求内容过大', 'INVALID_FEEDBACK', 413, origin)
  }
  const text = await request.text()
  if (text.length > MAX_FEEDBACK_BYTES) {
    return errorResponse('请求内容过大', 'INVALID_FEEDBACK', 413, origin)
  }

  let body: FeedbackBody
  try {
    body = JSON.parse(text || '{}') as FeedbackBody
  } catch {
    return errorResponse('请求格式无效', 'INVALID_FEEDBACK', 400, origin)
  }

  // 蜜罐命中时按成功返回，避免机器人反复尝试
  if (typeof body.website === 'string' && body.website.trim()) {
    return jsonResponse({ ok: true }, 200, origin)
  }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message) {
    return errorResponse('请填写建议内容', 'EMPTY_FEEDBACK', 400, origin)
  }
  if (message.length > MAX_FEEDBACK_LENGTH) {
    return errorResponse('建议内容不能超过 1000 字', 'FEEDBACK_TOO_LONG', 400, origin)
  }

  const locale = body.locale === 'en' ? 'en' : 'zh'
  const page = typeof body.page === 'string' ? body.page.slice(0, 300) : ''
  const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 254) : ''
  if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
    return errorResponse('请输入有效的邮箱地址', 'INVALID_CONTACT', 400, origin)
  }

  let response: Response
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.FEEDBACK_FROM?.trim() || DEFAULT_FEEDBACK_FROM,
        to: [to],
        reply_to: contact || undefined,
        subject: FEEDBACK_SUBJECT,
        text: buildFeedbackText(message, locale, page, contact),
      }),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return errorResponse('发送失败，请稍后重试', 'FEEDBACK_FAILED', 502, origin)
  }

  if (!response.ok) {
    // 只记录状态码，不把反馈正文写进日志
    console.error('反馈邮件发送失败', response.status)
    return errorResponse('发送失败，请稍后重试', 'FEEDBACK_FAILED', 502, origin)
  }

  return jsonResponse({ ok: true }, 200, origin)
}

async function handleParse(request: Request, env: Env, origin: string | null): Promise<Response> {
  if (!env.MEDIA_SIGNING_KEY || env.MEDIA_SIGNING_KEY.length < 16) {
    return errorResponse(
      '线上解析服务尚未完成配置，请稍后重试',
      'SERVICE_MISCONFIGURED',
      503,
      origin,
    )
  }

  const body = await readJsonBody(request)
  const input = typeof body.url === 'string' ? body.url.trim() : ''
  if (!input || input.length > MAX_INPUT_LENGTH) {
    return errorResponse('请输入有效的分享链接', 'INVALID_LINK', 400, origin)
  }

  // 先提取链接并按域名分发，避免 Worker 被当作任意站点代理
  const target = extractUrl(input)
  const platform = detectPlatform(target.hostname)
  const raw = await parseByPlatform(platform, input, target)
  const data = await normalizeResult(
    raw,
    platform,
    new URL(request.url).origin,
    env.MEDIA_SIGNING_KEY,
  )
  return jsonResponse({ ok: true, data }, 200, origin)
}

const MEDIA_UA = MOBILE_UA

async function handleMedia(
  request: Request,
  env: Env,
  origin: string | null,
  token: string,
  download: boolean,
): Promise<Response> {
  if (!env.MEDIA_SIGNING_KEY || env.MEDIA_SIGNING_KEY.length < 16) {
    return errorResponse('媒体代理尚未完成配置', 'SERVICE_MISCONFIGURED', 503, origin)
  }

  const payload = await verifyToken(token, env.MEDIA_SIGNING_KEY)
  if (!payload) {
    return errorResponse('媒体链接已失效，请重新解析', 'INVALID_TOKEN', 403, origin)
  }
  const generic = payload.g === true
  if (!mediaUrlAllowed(payload.u, generic)) {
    return errorResponse('媒体地址不受支持', 'UNSUPPORTED_MEDIA', 403, origin)
  }

  const upstreamHeaders = new Headers({
    'User-Agent': MEDIA_UA,
    Accept: '*/*',
  })
  if (payload.r) upstreamHeaders.set('Referer', payload.r)
  const range = request.headers.get('range')
  if (range) upstreamHeaders.set('Range', range)
  const ifRange = request.headers.get('if-range')
  if (ifRange) upstreamHeaders.set('If-Range', ifRange)

  let response: Response
  try {
    response = await fetch(payload.u, {
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    })
  } catch {
    return errorResponse('媒体下载超时或连接失败', 'MEDIA_FAILED', 502, origin)
  }

  if (!mediaUrlAllowed(response.url || payload.u, generic)) {
    response.body?.cancel().catch(() => {})
    return errorResponse('媒体地址跳转不受支持', 'UNSUPPORTED_MEDIA', 403, origin)
  }
  if (!response.ok && response.status !== 416) {
    response.body?.cancel().catch(() => {})
    return errorResponse(`媒体源返回 ${response.status}`, 'MEDIA_FAILED', 502, origin)
  }

  if (generic) {
    const contentType = String(response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase()
    if (
      contentType &&
      !/^(?:video|audio|image)\//.test(contentType) &&
      !contentType.startsWith('application/octet-stream')
    ) {
      response.body?.cancel().catch(() => {})
      return errorResponse('媒体地址返回了非媒体内容', 'UNSUPPORTED_MEDIA', 403, origin)
    }
  }

  const headers = new Headers(corsHeaders(origin))
  for (const name of [
    'Content-Type',
    'Content-Length',
    'Content-Range',
    'Accept-Ranges',
    'ETag',
    'Last-Modified',
  ]) {
    const value = response.headers.get(name)
    if (value) headers.set(name, value)
  }
  if (
    !headers.has('Content-Type') ||
    headers.get('Content-Type')?.startsWith('application/octet-stream')
  ) {
    headers.set('Content-Type', guessContentType(payload.f))
  }
  if (download) headers.set('Content-Disposition', contentDisposition(payload.f))
  headers.set('Cache-Control', 'private, max-age=3600')

  return new Response(request.method === 'HEAD' ? null : response.body, {
    status: response.status,
    headers,
  })
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const origin = request.headers.get('Origin')

  if (origin && !isAllowedOrigin(origin, env)) {
    return errorResponse('当前页面来源不允许访问解析服务', 'FORBIDDEN_ORIGIN', 403, null)
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin),
    })
  }

  if (url.pathname === '/health') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return errorResponse('方法不允许', 'METHOD_NOT_ALLOWED', 405, origin)
    }
    const configured = Boolean(env.MEDIA_SIGNING_KEY && env.MEDIA_SIGNING_KEY.length >= 16)
    return jsonResponse(
      {
        ok: true,
        service: SERVICE_NAME,
        version: 2,
        engine: configured,
        engineVersion: 'multi-platform-v1',
        platforms: 6,
        feedback: Boolean(env.RESEND_API_KEY && env.FEEDBACK_TO),
        cookies: { douyin: false, redbook: false, weibo: false },
        configPath: '',
      },
      200,
      origin,
    )
  }

  if (url.pathname === '/feedback') {
    if (request.method !== 'POST') {
      return errorResponse('方法不允许', 'METHOD_NOT_ALLOWED', 405, origin)
    }
    try {
      return await handleFeedback(request, env, origin)
    } catch (error) {
      console.error('反馈接口失败', error)
      return errorResponse('发送失败，请稍后重试', 'FEEDBACK_FAILED', 500, origin)
    }
  }

  if (url.pathname === '/parse') {
    if (request.method !== 'POST') {
      return errorResponse('方法不允许', 'METHOD_NOT_ALLOWED', 405, origin)
    }
    try {
      return await handleParse(request, env, origin)
    } catch (error) {
      if (error instanceof ExtractError) {
        const status = error.code === 'RATE_LIMITED' ? 429 : 422
        return errorResponse(error.message, error.code, status, origin)
      }
      console.error('解析失败', error)
      return errorResponse('解析失败，请稍后重试', 'PARSE_FAILED', 500, origin)
    }
  }

  const mediaPrefix = url.pathname.startsWith('/download/')
    ? '/download/'
    : url.pathname.startsWith('/media/')
      ? '/media/'
      : ''
  if (mediaPrefix) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return errorResponse('方法不允许', 'METHOD_NOT_ALLOWED', 405, origin)
    }
    const token = url.pathname.slice(mediaPrefix.length)
    try {
      return await handleMedia(request, env, origin, token, mediaPrefix === '/download/')
    } catch (error) {
      console.error('媒体代理失败', error)
      return errorResponse('媒体下载失败，请重新解析后重试', 'MEDIA_FAILED', 502, origin)
    }
  }

  return errorResponse('接口不存在', 'NOT_FOUND', 404, origin)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env)
  },
}
