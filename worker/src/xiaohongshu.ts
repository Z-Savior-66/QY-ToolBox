/**
 * 小红书笔记解析
 *
 * 小红书对匿名请求风控较严，这里使用移动端 UA 读取分享页，
 * 从 window.__INITIAL_STATE__ 提取笔记数据。视频优先取 h265 转码流
 * （无水印），图集可重写为 ci.xiaohongshu.com 的原图地址。
 */

import {
  ExtractError,
  MOBILE_UA,
  extractUrl,
  matchHost,
  normalizeUrl,
  takeJsonValue,
  type ParsedMedia,
  type RawImage,
} from './shared'

const HOSTS = ['xiaohongshu.com', 'xhslink.com', 'xhslink.cn', 'xhsurl.com', 'xhsurl.cn']
const SHORT_HOSTS = ['xhslink.com', 'xhslink.cn', 'xhsurl.com', 'xhsurl.cn']
const REFERER = 'https://www.xiaohongshu.com/'

type JsonRecord = Record<string, unknown>

export function isXiaohongshuHost(hostname: string): boolean {
  return matchHost(hostname, HOSTS)
}

export function extractXiaohongshuUrl(input: string): URL {
  const target = extractUrl(input)
  if (!isXiaohongshuHost(target.hostname)) {
    throw new ExtractError('该链接不是小红书链接', 'UNSUPPORTED_URL')
  }
  return target
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null
}

function pageHeaders(): Record<string, string> {
  return {
    'User-Agent': MOBILE_UA,
    Referer: REFERER,
    Accept: 'text/html,application/xhtml+xml',
  }
}

/** 短链先读取一次 Location，失败时完整跟随并校验最终地址 */
async function resolveShortLink(target: URL): Promise<URL> {
  if (!matchHost(target.hostname, SHORT_HOSTS)) return target
  const headers = pageHeaders()

  try {
    const response = await fetch(target.toString(), {
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(15000),
    })
    const location = response.headers.get('location')
    response.body?.cancel().catch(() => {})
    if (location) {
      const next = new URL(location, target)
      if (matchHost(next.hostname, ['xiaohongshu.com'])) return next
    }
  } catch {
    // 手动读取跳转失败时尝试完整跟随
  }

  try {
    const response = await fetch(target.toString(), {
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(15000),
    })
    response.body?.cancel().catch(() => {})
    const finalUrl = new URL(response.url)
    if (
      matchHost(finalUrl.hostname, ['xiaohongshu.com']) &&
      /\/(discovery\/item|explore)\//.test(finalUrl.pathname)
    ) {
      return finalUrl
    }
  } catch {
    // 保留原链接，交给后续提示处理
  }
  return target
}

function restrictionHint(finalUrl: string, html: string): string {
  // 「当前网络存在风险」是小红书对服务端出口 IP 的风控，与笔记本身无关，提示需区分
  if (html.includes('当前网络存在风险')) {
    return '小红书判定当前解析服务网络存在风险，请稍后重试，或更换平台、解析工具'
  }
  if (
    /\/404(?:[/?]|$)|website-login\/error/.test(finalUrl) ||
    html.includes('当前笔记暂时无法浏览')
  ) {
    return '该笔记被小红书限制访问（暂时无法浏览），请确认链接在浏览器中可以打开'
  }
  if (/website-login/.test(finalUrl)) {
    return '该笔记需要登录后才能查看，请在本机版配置 Cookie 后重试'
  }
  return ''
}

function parseInitialState(html: string): JsonRecord {
  const match = html.match(/window\.__INITIAL_STATE__\s*=\s*/)
  if (!match || match.index === undefined) {
    throw new ExtractError('未获取到笔记数据，该笔记可能被限制访问或需要登录')
  }
  const raw = takeJsonValue(html, match.index + match[0].length)
  if (!raw) throw new ExtractError('小红书返回了无效数据，请稍后重试')

  // 页面会把未定义字段输出成 undefined，直接解析会失败
  const text = raw
    .replace(/:undefined/g, ':null')
    .replace(/,undefined/g, ',null')
    .replace(/\[undefined/g, '[null')
  try {
    return asRecord(JSON.parse(text)) ?? {}
  } catch {
    throw new ExtractError('小红书返回了无效数据，请稍后重试')
  }
}

function noteFromState(state: JsonRecord): JsonRecord | null {
  const noteData = asRecord(asRecord(asRecord(state.noteData)?.data)?.noteData)
  if (noteData) return noteData
  const note = asRecord(state.note)
  const noteId = note?.currentNoteId
  const map = asRecord(note?.noteDetailMap)
  const entry = noteId ? asRecord(map?.[String(noteId)]) : null
  return asRecord(entry?.note)
}

function rewriteImageUrl(url: string): string {
  if (!url.includes('notes_pre_post')) return url
  const imgId = url.slice(url.lastIndexOf('/') + 1).split('!')[0]
  const spectrum = url.includes('spectrum') ? 'spectrum/' : ''
  return `https://ci.xiaohongshu.com/notes_pre_post/${spectrum}${imgId}?imageView2/format/jpg`
}

function livePhotoUrl(item: JsonRecord): string {
  const stream = asRecord(item.stream)
  const list = Array.isArray(stream?.h264) ? stream.h264 : []
  let url = ''
  for (const entry of list) {
    const masterUrl = asRecord(entry)?.masterUrl
    if (typeof masterUrl === 'string' && masterUrl) url = masterUrl
  }
  return normalizeUrl(url)
}

function mediaFromNote(note: JsonRecord): ParsedMedia {
  const stream = asRecord(asRecord(asRecord(note.video)?.media)?.stream)
  const h265 = Array.isArray(stream?.h265) ? stream.h265 : []
  const h264 = Array.isArray(stream?.h264) ? stream.h264 : []
  const videoUrl = normalizeUrl(
    asRecord(h265[0])?.masterUrl || asRecord(h264[0])?.masterUrl,
  )

  const imageList = Array.isArray(note.imageList) ? note.imageList : []
  const images: RawImage[] = []
  if (!videoUrl) {
    for (const entry of imageList) {
      const item = asRecord(entry)
      if (!item) continue
      const raw = String(item.urlDefault || item.url || '')
      if (!raw) continue
      const live = item.livePhoto ? livePhotoUrl(item) : ''
      images.push({
        url: rewriteImageUrl(raw),
        ...(live ? { live_photo_url: live } : {}),
      })
    }
  }

  if (!videoUrl && images.length === 0) {
    throw new ExtractError('该笔记没有可下载的视频或图片，可能已被限制访问')
  }

  const firstImage = asRecord(imageList[0])
  const user = asRecord(note.user)
  return {
    canonicalUrl: '',
    title: String(note.title || '').trim(),
    video_url: videoUrl,
    music_url: '',
    cover_url: normalizeUrl(firstImage?.urlDefault || firstImage?.url),
    images,
    author: {
      uid: String(user?.userId ?? ''),
      name: String(user?.nickname || user?.nickName || ''),
      avatar: normalizeUrl(user?.avatar),
    },
    referer: REFERER,
  }
}

export async function parseXiaohongshu(input: string): Promise<ParsedMedia> {
  const target = await resolveShortLink(extractXiaohongshuUrl(input))

  let response: Response
  try {
    response = await fetch(target.toString(), {
      redirect: 'follow',
      headers: pageHeaders(),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ExtractError('无法连接小红书，请稍后重试')
  }

  const html = await response.text()
  const finalUrl = response.url || target.toString()
  if (!response.ok) {
    const hint = restrictionHint(finalUrl, html)
    if (hint) throw new ExtractError(hint, 'RESTRICTED')
    throw new ExtractError(`小红书返回 ${response.status}，请稍后重试`)
  }

  const hint = restrictionHint(finalUrl, html)
  if (hint) throw new ExtractError(hint, 'RESTRICTED')

  const note = noteFromState(parseInitialState(html))
  if (!note) {
    throw new ExtractError('未获取到笔记信息，笔记可能被限制访问或需要登录', 'RESTRICTED')
  }

  const media = mediaFromNote(note)
  media.canonicalUrl = finalUrl
  return media
}
