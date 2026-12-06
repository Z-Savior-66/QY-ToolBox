/**
 * 抖音公开作品解析
 *
 * Worker 不接收用户 Cookie，只解析公开作品。抖音分享页需要匿名 ttwid
 * 访客标识，因此先向固定接口注册，再读取页面中的 _ROUTER_DATA。
 * 分享页不可用时回退到网页详情接口。解析思路参考 pwh-pwh/douyinVd
 * （MIT）与本机 scripts/extract/douyin.mjs。
 */

import { ExtractError, type ExtractErrorCode } from './shared'

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const DETAIL_UA = 'Mozilla/5.0 (compatible; Bingbot/2.0; +http://www.bing.com/bingbot.htm)'
const TTWID_URL = 'https://ttwid.bytedance.com/ttwid/union/register/'
const PLAY_URL = 'https://www.iesdouyin.com/aweme/v1/play/?video_id=%s&ratio=1080p&line=0'
const TTWID_TTL = 25 * 60 * 1000
const VIDEO_ID_PATTERN = /^\d{10,32}$/

export type DouyinErrorCode = ExtractErrorCode

export class DouyinError extends ExtractError {
  constructor(message: string, code: DouyinErrorCode = 'PARSE_FAILED') {
    super(message, code)
    this.name = 'DouyinError'
  }
}

interface DouyinImage {
  url: string
  live_photo_url?: string
}

export interface DouyinRaw {
  awemeId: string
  title: string
  video_url: string
  music_url: string
  cover_url: string
  images: DouyinImage[]
  author: {
    uid: string
    name: string
    avatar: string
  }
}

interface PlayAddr {
  uri?: string
  url_list?: string[]
}

interface ShareImage {
  url_list?: string[]
  video?: {
    play_addr?: PlayAddr
  }
}

interface ShareItem {
  aweme_id?: string
  desc?: string
  author?: {
    sec_uid?: string
    nickname?: string
    avatar_thumb?: {
      url_list?: string[]
    }
  }
  video?: {
    play_addr?: PlayAddr
    cover?: {
      url_list?: string[]
    }
  }
  music?: {
    play_url?: {
      url_list?: string[]
    }
  }
  images?: ShareImage[]
}

interface ShareFilter {
  filter_reason?: string
  notice?: string
  detail_msg?: string
}

interface DetailImage {
  url_list?: string[]
  download_url_list?: string[]
}

interface AwemeDetail {
  aweme_id?: string
  desc?: string
  author?: {
    sec_uid?: string
    nickname?: string
    avatar_thumb?: {
      url_list?: string[]
    }
  }
  video?: {
    play_addr?: PlayAddr
    cover?: {
      url_list?: string[]
    }
  }
  images?: DetailImage[]
}

interface ShareResponse {
  loaderData?: Record<
    string,
    {
      videoInfoRes?: {
        item_list?: ShareItem[]
        filter_list?: ShareFilter[]
      }
    }
  >
}

let ttwid = ''
let ttwidAt = 0

function failure(message: string, code: DouyinErrorCode = 'PARSE_FAILED'): DouyinError {
  return new DouyinError(message, code)
}

function cookieParts(cookie: string): string[] {
  return String(cookie || '')
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
}

function hasCookie(cookie: string, name: string): boolean {
  return cookieParts(cookie).some((item) => item.startsWith(`${name}=`))
}

/** 自动注册 ttwid，抖音分享页需要该访客标识才返回作品数据 */
async function ensureTtwid(force = false): Promise<string> {
  if (!force && ttwid && Date.now() - ttwidAt < TTWID_TTL) return ttwid

  let response: Response
  try {
    response = await fetch(TTWID_URL, {
      method: 'POST',
      headers: {
        'User-Agent': MOBILE_UA,
        'Content-Type': 'application/json',
        Referer: 'https://www.douyin.com/',
      },
      body: JSON.stringify({
        region: 'cn',
        aid: 1768,
        needFid: false,
        service: 'www.ixigua.com',
        migrate_info: { ticket: '', source: 'worker' },
        cbUrlProtocol: 'https',
        union: true,
      }),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    throw failure('无法连接抖音，请稍后重试')
  }

  await response.text().catch(() => {})
  const value = response.headers
    .getSetCookie()
    .map((item) => item.split(';')[0])
    .filter(Boolean)
    .join('; ')

  if (!response.ok || !value) {
    throw failure('抖音访问校验初始化失败，请稍后重试')
  }

  ttwid = value
  ttwidAt = Date.now()
  return ttwid
}

async function buildCookie(userCookie: string): Promise<string> {
  const base = String(userCookie || '').trim()
  if (hasCookie(base, 'ttwid')) return base
  const guest = await ensureTtwid()
  return base ? `${base}; ${guest}` : guest
}

async function douyinRequest(url: string, cookie: string, timeout = 15000): Promise<Response> {
  try {
    return await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': MOBILE_UA,
        Referer: 'https://www.douyin.com/',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      signal: AbortSignal.timeout(timeout),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw failure('抖音响应超时，请稍后重试')
    }
    throw failure('无法连接抖音，请稍后重试')
  }
}

function videoIdFromUrl(value: string): string {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return ''
  }

  const modal = parsed.searchParams.get('modal_id')
  if (modal && VIDEO_ID_PATTERN.test(modal)) return modal

  const match = parsed.pathname.match(/\/(?:video|note|slides)\/(\d{10,32})(?:\/|$)/)
  return match ? match[1] : ''
}

async function resolveVideoId(target: URL, cookie: string): Promise<string> {
  const direct = videoIdFromUrl(target.toString())
  if (direct) return direct

  const host = target.hostname.toLowerCase()
  if (host !== 'v.douyin.com' && !host.endsWith('.v.douyin.com')) {
    throw failure('未能从链接中识别抖音作品，请确认链接完整', 'INVALID_LINK')
  }

  const response = await douyinRequest(target.toString(), cookie, 20000)
  response.body?.cancel().catch(() => {})
  const id = videoIdFromUrl(response.url)
  if (id) return id

  let finalUrl: URL | null = null
  try {
    finalUrl = new URL(response.url)
  } catch {
    // 保留空值，按无法识别的链接处理
  }
  if (
    finalUrl &&
    (finalUrl.hostname.endsWith('douyin.com') || finalUrl.hostname.endsWith('iesdouyin.com')) &&
    (finalUrl.pathname === '/' || finalUrl.pathname === '/home')
  ) {
    throw failure('分享链接已失效，请在抖音中重新复制分享链接', 'INVALID_LINK')
  }
  throw failure('暂不支持该类型的抖音分享链接', 'UNSUPPORTED_URL')
}

function pickUrl(list: unknown): string {
  if (!Array.isArray(list)) return ''
  const urls = list.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  )
  return urls.find((item) => !item.includes('.webp')) || urls[0] || ''
}

function playUrl(playAddr: PlayAddr | undefined): string {
  const direct = pickUrl(playAddr?.url_list)
  const fallback = playAddr?.uri ? PLAY_URL.replace('%s', playAddr.uri) : ''
  return (direct || fallback).replace('playwm', 'play')
}

function filterMessage(filter: ShareFilter | null | undefined): string {
  if (!filter) return ''
  if (filter.filter_reason === 'status_self_see') return '该作品已设为私密或仅自己可见'
  if (filter.filter_reason === 'status_deleted') return '该作品已被删除'
  return filter.notice || filter.detail_msg || '该作品当前不可见'
}

async function loadSharePage(
  id: string,
  cookie: string,
): Promise<{ item: ShareItem | null; filter: ShareFilter | null }> {
  const response = await douyinRequest(`https://m.douyin.com/share/video/${id}`, cookie)
  if (response.status === 429) {
    throw failure('请求过于频繁，请稍后重试', 'RATE_LIMITED')
  }
  if (!response.ok) {
    throw failure(`抖音返回 ${response.status}，请稍后重试`)
  }

  const html = await response.text()
  const match = html.match(/window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})<\/script>/)
  if (!match) return { item: null, filter: null }

  let data: ShareResponse
  try {
    data = JSON.parse(match[1]) as ShareResponse
  } catch {
    return { item: null, filter: null }
  }

  const pages = data.loaderData || {}
  const videoInfo = Object.values(pages).find((page) => page?.videoInfoRes)?.videoInfoRes
  return {
    item: videoInfo?.item_list?.[0] || null,
    filter: videoInfo?.filter_list?.[0] || null,
  }
}

function normalizeItem(item: ShareItem, awemeId: string): DouyinRaw {
  const images: DouyinImage[] = Array.isArray(item.images)
    ? item.images
        .map((image) => {
          const url = pickUrl(image?.url_list)
          if (!url) return null
          const livePhoto = playUrl(image?.video?.play_addr)
          return {
            url,
            ...(livePhoto ? { live_photo_url: livePhoto } : {}),
          }
        })
        .filter((image): image is DouyinImage => Boolean(image))
    : []

  return {
    awemeId,
    title: String(item.desc || '').trim(),
    video_url: images.length === 0 ? playUrl(item.video?.play_addr) : '',
    music_url: images.length ? pickUrl(item.music?.play_url?.url_list) : '',
    cover_url: pickUrl(item.video?.cover?.url_list),
    images,
    author: {
      uid: item.author?.sec_uid || '',
      name: item.author?.nickname || '',
      avatar: pickUrl(item.author?.avatar_thumb?.url_list),
    },
  }
}

function detailImages(images: DetailImage[] | undefined): DouyinImage[] {
  if (!Array.isArray(images)) return []
  return images
    .map((image) => {
      const list = image.download_url_list?.length
        ? image.download_url_list
        : image.url_list || []
      const url = pickUrl(list)
      return url && !url.includes('/obj/') ? { url } : null
    })
    .filter((image): image is DouyinImage => Boolean(image))
}

/** 分享页受限时回退到网页详情接口；该接口不保证匿名可用 */
async function parseDetail(id: string): Promise<DouyinRaw> {
  const detailUrl =
    `https://www.douyin.com/aweme/v1/web/aweme/detail/?aweme_id=${id}` +
    '&aid=6383&device_platform=webapp'

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response
    try {
      response = await fetch(detailUrl, {
        headers: {
          'User-Agent': DETAIL_UA,
          Referer: 'https://www.douyin.com/',
        },
        signal: AbortSignal.timeout(15000),
      })
    } catch {
      continue
    }

    const text = await response.text()
    try {
      const payload = JSON.parse(text) as { aweme_detail?: AwemeDetail }
      const detail = payload.aweme_detail
      if (!detail) continue

      const images = detailImages(detail.images)
      return {
        awemeId: detail.aweme_id || id,
        title: String(detail.desc || '').trim(),
        video_url: images.length === 0 ? playUrl(detail.video?.play_addr) : '',
        music_url: '',
        cover_url: pickUrl(detail.video?.cover?.url_list),
        images,
        author: {
          uid: detail.author?.sec_uid || '',
          name: detail.author?.nickname || '',
          avatar: pickUrl(detail.author?.avatar_thumb?.url_list),
        },
      }
    } catch {
      // 继续重试
    }
  }

  throw failure('未获取到作品信息，请确认链接有效或稍后重试')
}

export function isDouyinHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return (
    host === 'douyin.com' ||
    host.endsWith('.douyin.com') ||
    host === 'iesdouyin.com' ||
    host.endsWith('.iesdouyin.com')
  )
}

/** 从分享文案中提取链接，兼容省略协议头的抖音短链 */
export function extractDouyinUrl(input: string): URL {
  const text = String(input || '')
  const match = text.match(/https?:\/\/[^\s"'<>]+/i)
  const raw = match
    ? match[0]
    : (text.match(/(?:v|www|m)\.douyin\.com\/[^\s"'<>]+/i)?.[0] ?? '')
  if (!raw) throw failure('没有找到有效的抖音链接', 'INVALID_LINK')

  const cleaned = raw.replace(/[),.;，。；、）]+$/u, '')
  let target: URL
  try {
    target = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`)
  } catch {
    throw failure('请输入有效的抖音分享链接', 'INVALID_LINK')
  }

  if (!isDouyinHost(target.hostname)) {
    throw failure('线上版目前仅支持抖音链接', 'UNSUPPORTED_URL')
  }
  return target
}

export async function parseDouyin(input: string): Promise<DouyinRaw> {
  const target = extractDouyinUrl(input)
  let cookie = await buildCookie('')
  const id = await resolveVideoId(target, cookie)

  let page = await loadSharePage(id, cookie)
  if (!page.item) {
    // ttwid 可能失效，刷新后重试一次
    ttwid = ''
    ttwidAt = 0
    cookie = await ensureTtwid(true)
    page = await loadSharePage(id, cookie)
  }

  if (page.item) {
    const raw = normalizeItem(page.item, id)
    if (!raw.video_url && raw.images.length === 0) {
      throw failure(filterMessage(page.filter) || '未解析到可下载的视频或图片')
    }
    return raw
  }

  return parseDetail(id)
}
