/**
 * 微博视频与图文解析
 *
 * 视频页（h5.video.weibo.com/show/、weibo.com/tv/show/、show?fid=）调用 h5 组件
 * 接口，正文参数必须使用 form-urlencoded；普通微博链接回退到移动版状态接口。
 * t.cn 短链先跟随跳转展开。
 */

import {
  DESKTOP_UA,
  ExtractError,
  MOBILE_UA,
  extractUrl,
  matchHost,
  normalizeUrl,
  stripHtml,
  takeJsonValue,
  type ParsedMedia,
} from './shared'

const HOSTS = ['weibo.com', 'weibo.cn', 't.cn']
const MAX_REDIRECTS = 6

interface WeiboComponentInfo {
  title?: string
  text?: string
  author?: string
  avatar?: string
  cover_image?: string
  urls?: Record<string, unknown>
}

interface WeiboComponentResponse {
  data?: {
    Component_Play_Playinfo?: WeiboComponentInfo | null
  }
}

interface WeiboPic {
  large?: { url?: string }
  original?: { url?: string }
  bmiddle?: { url?: string }
  url?: string
}

interface WeiboStatus {
  text?: string
  user?: {
    screen_name?: string
    avatar_large?: string
  }
  pics?: WeiboPic[]
  page_info?: {
    media_info?: {
      stream_url_hd?: string
      stream_url?: string
    }
    page_pic?: { url?: string } | string
  }
}

interface WeiboStatusResponse {
  ok?: number
  data?: WeiboStatus
}

export function isWeiboHost(hostname: string): boolean {
  return matchHost(hostname, HOSTS)
}

export function extractWeiboUrl(input: string): URL {
  const target = extractUrl(input)
  if (!isWeiboHost(target.hostname)) {
    throw new ExtractError('该链接不是微博链接', 'UNSUPPORTED_URL')
  }
  return target
}

async function request(url: string, headers: Record<string, string>): Promise<Response> {
  try {
    return await fetch(url, {
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ExtractError('无法连接微博，请稍后重试')
  }
}

/** t.cn 短链需要先展开为微博正文页 */
async function resolveShortLink(target: URL): Promise<URL> {
  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!matchHost(current.hostname, ['t.cn'])) return current
    const response = await request(current.toString(), {
      'User-Agent': MOBILE_UA,
      Accept: 'text/html,application/xhtml+xml',
    })
    response.body?.cancel().catch(() => {})
    if (!response.url || response.url === current.toString()) break
    current = new URL(response.url)
  }
  if (matchHost(current.hostname, ['t.cn'])) {
    throw new ExtractError('微博短链已失效，请重新复制分享链接', 'INVALID_LINK')
  }
  return current
}

function videoOid(target: URL): string {
  const fid = target.searchParams.get('fid')
  if (fid) return fid
  const show = target.pathname.match(/^\/(?:tv\/)?show\/([^/]+)\/?$/)
  return show ? decodeURIComponent(show[1]) : ''
}

function statusId(target: URL): string {
  const named = target.pathname.match(/\/(?:status|detail)\/([0-9A-Za-z]+)/)
  if (named) return named[1]
  // weibo.com/<uid>/<mid>
  const parts = target.pathname.split('/').filter(Boolean)
  if (parts.length >= 2 && /^\d+$/.test(parts[0])) return parts[parts.length - 1]
  return ''
}

function firstUrlValue(urls: Record<string, unknown> | undefined): string {
  if (!urls || typeof urls !== 'object') return ''
  for (const value of Object.values(urls)) {
    if (typeof value === 'string' && value) return value
  }
  return ''
}

function imageFromPic(pic: WeiboPic): string {
  return (
    pic.large?.url ||
    pic.original?.url ||
    pic.bmiddle?.url ||
    (typeof pic.url === 'string' ? pic.url : '')
  )
}

/** 从移动版状态接口或 $render_data 提取统一的原始结果 */
function mediaFromStatus(status: WeiboStatus): ParsedMedia {
  const images = Array.isArray(status.pics)
    ? status.pics
        .map((pic) => imageFromPic(pic))
        .filter(Boolean)
        .map((url) => ({ url }))
    : []

  const mediaInfo = status.page_info?.media_info
  const videoUrl = normalizeUrl(mediaInfo?.stream_url_hd || mediaInfo?.stream_url)
  const pagePic = status.page_info?.page_pic
  const coverUrl =
    typeof pagePic === 'string'
      ? normalizeUrl(pagePic)
      : normalizeUrl(pagePic?.url)

  return {
    canonicalUrl: '',
    title: stripHtml(status.text),
    video_url: videoUrl,
    music_url: '',
    cover_url: coverUrl,
    images,
    author: {
      uid: '',
      name: String(status.user?.screen_name || ''),
      avatar: normalizeUrl(status.user?.avatar_large),
    },
    referer: 'https://m.weibo.cn/',
  }
}

async function parseVideo(oid: string): Promise<ParsedMedia> {
  const body = new URLSearchParams({
    data: JSON.stringify({ Component_Play_Playinfo: { oid } }),
  }).toString()

  let response: Response
  try {
    response = await fetch(`https://h5.video.weibo.com/api/component?page=/show/${oid}`, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': MOBILE_UA,
        Referer: `https://h5.video.weibo.com/show/${oid}`,
        Accept: 'application/json, text/plain, */*',
      },
      body,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ExtractError('无法连接微博，请稍后重试')
  }

  let payload: WeiboComponentResponse
  try {
    payload = (await response.json()) as WeiboComponentResponse
  } catch {
    throw new ExtractError('微博返回了无效数据，请稍后重试')
  }

  const info = payload.data?.Component_Play_Playinfo
  if (!info) {
    throw new ExtractError('该微博视频不存在或已失效，请重新复制分享链接')
  }

  return {
    canonicalUrl: `https://h5.video.weibo.com/show/${oid}`,
    title: stripHtml(info.text) || String(info.title || '').trim(),
    video_url: normalizeUrl(firstUrlValue(info.urls)),
    music_url: '',
    cover_url: normalizeUrl(info.cover_image),
    images: [],
    author: {
      uid: '',
      name: String(info.author || ''),
      avatar: normalizeUrl(info.avatar),
    },
    referer: 'https://h5.video.weibo.com/',
  }
}

async function parseStatus(postId: string, originalUrl: string): Promise<ParsedMedia> {
  const apiUrl = `https://m.weibo.cn/statuses/show?id=${encodeURIComponent(postId)}`
  const response = await request(apiUrl, {
    'User-Agent': MOBILE_UA,
    Referer: 'https://m.weibo.cn/',
    'X-Requested-With': 'XMLHttpRequest',
    Accept: 'application/json, text/plain, */*',
  })
  const text = await response.text()
  try {
    const payload = JSON.parse(text) as WeiboStatusResponse
    if (payload.data) {
      const media = mediaFromStatus(payload.data)
      media.canonicalUrl = `https://m.weibo.cn/detail/${postId}`
      return media
    }
  } catch {
    // 回退到桌面页解析
  }

  const page = await request(originalUrl, {
    'User-Agent': DESKTOP_UA,
    Accept: 'text/html,application/xhtml+xml',
  })
  const html = await page.text()
  const marker = html.search(/\$render_data\s*=\s*/)
  if (marker >= 0) {
    const valueStart = html.indexOf('[', marker)
    const json = valueStart >= 0 ? takeJsonValue(html, valueStart) : ''
    if (json) {
      try {
        const list = JSON.parse(json) as { status?: WeiboStatus }[]
        const status = list?.[0]?.status
        if (status) {
          const media = mediaFromStatus(status)
          media.canonicalUrl = `https://m.weibo.cn/detail/${postId}`
          return media
        }
      } catch {
        // 交给统一错误提示
      }
    }
  }

  throw new ExtractError('未获取到微博内容，请确认链接有效或稍后重试')
}

export async function parseWeibo(input: string): Promise<ParsedMedia> {
  const target = await resolveShortLink(extractWeiboUrl(input))

  const oid = videoOid(target)
  if (oid) return parseVideo(oid)

  const postId = statusId(target)
  if (postId) return parseStatus(postId, target.toString())

  throw new ExtractError('未能从链接中识别微博内容，请使用视频或正文分享链接', 'INVALID_LINK')
}
