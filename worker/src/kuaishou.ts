/**
 * 快手公开作品解析
 *
 * 分享短链先展开到手机版作品页（v.m.chenzhongtech.com/fw/photo/<id>），
 * 页面数据在 window.INIT_STATE 中，且顶层键名会被混淆，需遍历各分支
 * 查找同时包含 result 与 photo 的对象。图集位于 ext_params.atlas。
 */

import {
  ExtractError,
  MOBILE_UA,
  extractUrl,
  matchHost,
  normalizeUrl,
  takeJsonValue,
  type ParsedMedia,
} from './shared'

const HOSTS = ['kuaishou.com', 'chenzhongtech.com', 'gifshow.com']
const REFERER = 'https://www.kuaishou.com/'
const MAX_REDIRECTS = 6

type JsonRecord = Record<string, unknown>

export function isKuaishouHost(hostname: string): boolean {
  return matchHost(hostname, HOSTS)
}

export function extractKuaishouUrl(input: string): URL {
  const target = extractUrl(input)
  if (!isKuaishouHost(target.hostname)) {
    throw new ExtractError('该链接不是快手链接', 'UNSUPPORTED_URL')
  }
  return target
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null
}

function firstMediaUrl(value: unknown): string {
  if (!Array.isArray(value)) return ''
  for (const item of value) {
    const record = asRecord(item)
    const url = record?.url
    if (typeof url === 'string' && url) return normalizeUrl(url)
  }
  return ''
}

/**
 * 快手作品 ID 只出现在 /short-video/ 与 /fw/photo/ 等路径中。
 * /f/<code> 是分享短码而非作品 ID，必须跟随跳转才能拿到真实 ID。
 */
function photoIdFromPath(pathname: string): string {
  const match = pathname.match(/\/(?:short-video|fw\/photo|fw\/long-video)\/([^/]+)\/?$/)
  return match ? match[1] : ''
}

/** /f/<code> 是分享短码，需要先换成作品 ID */
function shareCodeFromPath(pathname: string): string {
  const match = pathname.match(/^\/f\/([^/]+)\/?$/)
  return match ? match[1] : ''
}

/**
 * 手机版短链域名能把 /f/<code> 换成 /short-video/<id>。
 * www.kuaishou.com 的 /f/ 页面对服务端请求不稳定，因此优先走手机版域名。
 */
async function resolveShareCode(code: string): Promise<string> {
  let response: Response
  try {
    response = await fetch(`https://v.m.chenzhongtech.com/f/${code}`, {
      redirect: 'manual',
      headers: pageHeaders(),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return ''
  }
  response.body?.cancel().catch(() => {})
  const location = response.headers.get('location')
  if (!location) return ''
  try {
    return photoIdFromPath(new URL(location, 'https://www.kuaishou.com/').pathname)
  } catch {
    return ''
  }
}

function pageHeaders(): Record<string, string> {
  return {
    'User-Agent': MOBILE_UA,
    Referer: REFERER,
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  }
}

async function fetchPage(url: string): Promise<string> {
  let response: Response
  try {
    response = await fetch(url, {
      redirect: 'follow',
      headers: pageHeaders(),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ExtractError('无法连接快手，请稍后重试')
  }
  if (!response.ok) {
    response.body?.cancel().catch(() => {})
    if (response.status === 429) {
      throw new ExtractError('请求过于频繁，请稍后重试', 'RATE_LIMITED')
    }
    throw new ExtractError(`快手返回 ${response.status}，请稍后重试`)
  }
  return response.text()
}

/**
 * 只跟随 /short-video/ 形式的短链跳转；其余跳转视为作品页地址。
 * 与快手官方分享链路一致：v.kuaishou.com → www.kuaishou.com/short-video/<id>
 * → 手机版 /fw/photo/<id>。
 */
async function loadPage(target: URL): Promise<string> {
  // 已带作品 ID 的链接直接取手机版作品页，避免 www 短链页只返回空壳
  const directId = photoIdFromPath(target.pathname)
  if (directId) {
    return fetchPage(`https://v.m.chenzhongtech.com/fw/photo/${directId}`)
  }

  // /f/<code> 分享短码：先用手机版域名换成作品 ID，再取作品页
  const shareCode = shareCodeFromPath(target.pathname)
  if (shareCode) {
    const id = await resolveShareCode(shareCode)
    if (id) return fetchPage(`https://v.m.chenzhongtech.com/fw/photo/${id}`)
  }

  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response
    try {
      response = await fetch(current.toString(), {
        redirect: 'manual',
        headers: pageHeaders(),
        signal: AbortSignal.timeout(15000),
      })
    } catch {
      throw new ExtractError('无法连接快手，请稍后重试')
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      response.body?.cancel().catch(() => {})
      if (!location) break
      const next = new URL(location, current)
      if (/^\/short-video\/[^/]+\/?$/.test(next.pathname)) {
        current = next
        continue
      }
      // /fw/long-video/ 与 /fw/photo/ 数据一致，统一使用 photo 页面
      return fetchPage(next.toString().replace('/fw/long-video/', '/fw/photo/'))
    }

    if (response.ok) return response.text()
    response.body?.cancel().catch(() => {})
    break
  }

  const id = photoIdFromPath(target.pathname)
  if (id) return fetchPage(`https://v.m.chenzhongtech.com/fw/photo/${id}`)
  throw new ExtractError('未能从链接中识别快手作品，请确认链接完整', 'INVALID_LINK')
}

function parseInitialState(html: string): JsonRecord {
  const match = html.match(/window\.INIT_STATE\s*=\s*/)
  if (!match || match.index === undefined) {
    throw new ExtractError('未获取到快手作品数据，请确认链接有效或稍后重试')
  }
  const json = takeJsonValue(html, match.index + match[0].length)
  if (!json) throw new ExtractError('快手返回了无效数据，请稍后重试')
  try {
    const data = JSON.parse(json) as unknown
    return asRecord(data) ?? {}
  } catch {
    throw new ExtractError('快手返回了无效数据，请稍后重试')
  }
}

function findPhotoBranch(data: JsonRecord): JsonRecord {
  for (const value of Object.values(data)) {
    const record = asRecord(value)
    if (record && 'result' in record && 'photo' in record) return record
  }
  throw new ExtractError('未获取到作品信息，请确认链接有效或稍后重试')
}

function atlasImages(photo: JsonRecord): { url: string }[] {
  const extParams = asRecord(photo.ext_params)
  const atlas = asRecord(extParams?.atlas) ?? asRecord(photo.ext_atlas)
  if (!atlas) return []

  const cdnList = Array.isArray(atlas.cdn) ? atlas.cdn : []
  const cdn = cdnList.find((item): item is string => typeof item === 'string' && item.length > 0)
  const list = Array.isArray(atlas.list) ? atlas.list : []
  if (!cdn) return []

  return list
    .map((item) => {
      const value = typeof item === 'string' ? item : asRecord(item)?.url
      if (typeof value !== 'string' || !value) return null
      return {
        url: /^https?:\/\//i.test(value)
          ? value
          : `https://${cdn}/${value.replace(/^\/+/, '')}`,
      }
    })
    .filter((image): image is { url: string } => Boolean(image))
}

export async function parseKuaishou(input: string): Promise<ParsedMedia> {
  const target = extractKuaishouUrl(input)
  const data = parseInitialState(await loadPage(target))
  const branch = findPhotoBranch(data)

  const resultCode = Number(branch.result)
  if (resultCode !== 1) {
    throw new ExtractError(
      `获取作品信息失败（result=${resultCode}），作品可能已删除或仅作者可见`,
    )
  }

  const photo = asRecord(branch.photo)
  if (!photo) throw new ExtractError('未获取到作品信息，请稍后重试')

  const images = atlasImages(photo)
  const videoUrl = firstMediaUrl(photo.mainMvUrls)
  if (!videoUrl && images.length === 0) {
    throw new ExtractError('未解析到可下载的视频或图片')
  }

  const photoId =
    photo.photoId || photo.photo_id || photoIdFromPath(target.pathname)
  return {
    canonicalUrl: photoId
      ? `https://www.kuaishou.com/short-video/${String(photoId)}`
      : target.toString(),
    title: String(photo.caption ?? '').trim(),
    video_url: videoUrl,
    music_url: '',
    cover_url: firstMediaUrl(photo.coverUrls),
    images,
    author: {
      uid: String(photo.userId ?? photo.userEid ?? ''),
      name: String(photo.userName ?? ''),
      avatar: normalizeUrl(photo.headUrl),
    },
    referer: REFERER,
  }
}
