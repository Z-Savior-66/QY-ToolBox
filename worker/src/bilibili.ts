/**
 * 哔哩哔哩公开视频解析
 *
 * 先取 view 接口的标题、封面与第一个分页的 cid，再取 html5 播放接口的
 * 合并流地址（匿名最高 720P）。b23.tv 短链逐跳读取 Location 展开。
 */

import {
  DESKTOP_UA,
  ExtractError,
  extractUrl,
  matchHost,
  normalizeUrl,
  type ParsedMedia,
} from './shared'

const HOSTS = ['bilibili.com', 'b23.tv']
const REFERER = 'https://www.bilibili.com/'
const MAX_REDIRECTS = 5

interface BiliViewResponse {
  code?: number
  message?: string
  data?: {
    bvid?: string
    aid?: number
    title?: string
    pic?: string
    owner?: {
      mid?: number
      name?: string
      face?: string
    }
    pages?: { cid?: number }[]
  }
}

interface BiliPlayResponse {
  code?: number
  message?: string
  data?: {
    durl?: { url?: string }[]
  }
}

export function isBilibiliHost(hostname: string): boolean {
  return matchHost(hostname, HOSTS)
}

function biliFailure(code: number, message?: string): ExtractError {
  if (code === -404) return new ExtractError('该视频不存在或已被删除')
  if (code === -403) return new ExtractError('该视频暂无访问权限')
  if (code === -412) return new ExtractError('请求被 B 站风控拦截，请稍后重试', 'RATE_LIMITED')
  const detail = message ? `：${message}` : ''
  return new ExtractError(`B 站接口返回错误（code ${code}${detail}）`)
}

async function biliRequest(url: string): Promise<Response> {
  try {
    return await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: REFERER,
        Accept: 'application/json, text/plain, */*',
      },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ExtractError('无法连接 B 站，请稍后重试')
  }
}

async function biliJson<T>(url: string): Promise<T> {
  const response = await biliRequest(url)
  if (!response.ok) {
    response.body?.cancel().catch(() => {})
    throw new ExtractError(`B 站接口返回 ${response.status}，请稍后重试`)
  }
  try {
    return (await response.json()) as T
  } catch {
    throw new ExtractError('B 站返回了无效数据，请稍后重试')
  }
}

function videoIdFromUrl(target: URL): { bvid: string; aid: string; page: number } {
  const page = Math.max(1, Number(target.searchParams.get('p')) || 1)
  const bv = target.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/)
  if (bv) return { bvid: bv[1], aid: '', page }
  const av = target.pathname.match(/\/video\/av(\d+)/i)
  if (av) return { bvid: '', aid: av[1], page }
  return { bvid: '', aid: '', page }
}

/** b23.tv 短链只跟随跳转，直到落到作品页 */
async function resolveShortLink(target: URL): Promise<URL> {
  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const id = videoIdFromUrl(current)
    if (id.bvid || id.aid) return current
    if (!matchHost(current.hostname, ['b23.tv'])) break

    let response: Response
    try {
      response = await fetch(current.toString(), {
        redirect: 'manual',
        headers: { 'User-Agent': DESKTOP_UA },
        signal: AbortSignal.timeout(10000),
      })
    } catch {
      throw new ExtractError('无法连接 b23.tv 短链，请稍后重试')
    }
    response.body?.cancel().catch(() => {})
    const location = response.headers.get('location')
    if (!location) break
    current = new URL(location, current)
  }
  throw new ExtractError('未能从链接中识别 B 站视频，请确认链接完整', 'INVALID_LINK')
}

export async function parseBilibili(input: string): Promise<ParsedMedia> {
  const target = extractUrl(input)
  if (!isBilibiliHost(target.hostname)) {
    throw new ExtractError('该链接不是 B 站视频链接', 'UNSUPPORTED_URL')
  }

  const resolved = await resolveShortLink(target)
  const { bvid, aid, page } = videoIdFromUrl(resolved)

  const viewQuery = bvid
    ? `bvid=${encodeURIComponent(bvid)}`
    : `aid=${encodeURIComponent(aid)}`
  const view = await biliJson<BiliViewResponse>(
    `https://api.bilibili.com/x/web-interface/view?${viewQuery}`,
  )
  const viewCode = Number(view.code ?? 0)
  if (viewCode !== 0) throw biliFailure(viewCode, view.message)

  const info = view.data
  const pages = info?.pages ?? []
  if (!info || pages.length === 0) {
    throw new ExtractError('该视频没有可用的分页数据')
  }
  const currentPage = pages[Math.min(page - 1, pages.length - 1)]
  const cid = Number(currentPage?.cid ?? 0)
  if (!cid) throw new ExtractError('未能获取该视频的分页信息')

  const playQuery = bvid
    ? `bvid=${encodeURIComponent(bvid)}`
    : `avid=${encodeURIComponent(aid)}`
  const play = await biliJson<BiliPlayResponse>(
    'https://api.bilibili.com/x/player/playurl' +
      `?otype=json&fnver=0&fnval=0&qn=80&${playQuery}&cid=${cid}&platform=html5`,
  )
  const playCode = Number(play.code ?? 0)
  if (playCode !== 0) throw biliFailure(playCode, play.message)

  const videoUrl = normalizeUrl(play.data?.durl?.[0]?.url)
  if (!videoUrl) {
    throw new ExtractError('未能获取播放地址，该视频可能需要登录或大会员')
  }

  const finalBvid = info.bvid || bvid
  return {
    canonicalUrl: finalBvid
      ? `https://www.bilibili.com/video/${finalBvid}`
      : resolved.toString(),
    title: String(info.title || '').trim(),
    video_url: videoUrl,
    music_url: '',
    cover_url: normalizeUrl(info.pic),
    images: [],
    author: {
      uid: info.owner?.mid ? String(info.owner.mid) : '',
      name: String(info.owner?.name || ''),
      avatar: normalizeUrl(info.owner?.face),
    },
    referer: REFERER,
  }
}
