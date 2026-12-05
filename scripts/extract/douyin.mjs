/**
 * 抖音分享页解析
 *
 * 解析引擎依赖网页详情接口，该接口在未提供登录 Cookie 时会拒绝请求。
 * 这里改用移动端分享页：自动注册 ttwid 后读取 _ROUTER_DATA 中的媒体信息，
 * 无需用户登录即可解析公开作品。
 */
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const TTWID_URL = 'https://ttwid.bytedance.com/ttwid/union/register/'
const TTWID_TTL = 30 * 60 * 1000
const VIDEO_ID_PATTERN = /^\d{10,32}$/

let ttwid = ''
let ttwidAt = 0

function failure(message, code = 'PARSE_FAILED') {
  return Object.assign(new Error(message), { code })
}

function cookieParts(cookie) {
  return String(cookie || '')
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
}

function hasCookie(cookie, name) {
  return cookieParts(cookie).some((item) => item.startsWith(`${name}=`))
}

function withoutCookie(cookie, name) {
  return cookieParts(cookie)
    .filter((item) => !item.startsWith(`${name}=`))
    .join('; ')
}

/** 自动注册 ttwid，抖音分享页需要该访客标识才返回作品数据 */
async function ensureTtwid(force = false) {
  if (!force && ttwid && Date.now() - ttwidAt < TTWID_TTL) return ttwid
  let response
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
        migrate_info: { ticket: '', source: 'node' },
        cbUrlProtocol: 'https',
        union: true,
      }),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    throw failure('无法连接抖音，请检查网络后重试')
  }
  await response.text().catch(() => {})
  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : []
  const value = setCookies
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

async function buildCookie(userCookie) {
  const base = String(userCookie || '').trim()
  if (hasCookie(base, 'ttwid')) return base
  const guest = await ensureTtwid()
  return base ? `${base}; ${guest}` : guest
}

async function douyinRequest(url, cookie, timeout = 15000) {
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
    if (error?.name === 'TimeoutError') throw failure('抖音响应超时，请稍后重试')
    throw failure('无法连接抖音，请检查网络后重试')
  }
}

function videoIdFromUrl(value) {
  let parsed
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

async function resolveVideoId(target, cookie) {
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

  let finalUrl
  try {
    finalUrl = new URL(response.url)
  } catch {
    finalUrl = null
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

function pickUrl(list) {
  if (!Array.isArray(list)) return ''
  return (
    list.find((item) => typeof item === 'string' && !item.includes('.webp')) ||
    list.find((item) => typeof item === 'string') ||
    ''
  )
}

function filterMessage(filter) {
  if (!filter) return ''
  if (filter.filter_reason === 'status_self_see') return '该作品已设为私密或仅自己可见'
  if (filter.filter_reason === 'status_deleted') return '该作品已被删除'
  return filter.notice || filter.detail_msg || '该作品当前不可见'
}

async function loadSharePage(id, cookie) {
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

  let data
  try {
    data = JSON.parse(match[1])
  } catch {
    return { item: null, filter: null }
  }
  const pages = data?.loaderData || {}
  const info =
    pages['video_(id)/page']?.videoInfoRes ||
    pages['note_(id)/page']?.videoInfoRes ||
    Object.values(pages).find((page) => page?.videoInfoRes)?.videoInfoRes
  return {
    item: info?.item_list?.[0] || null,
    filter: info?.filter_list?.[0] || null,
  }
}

function normalizeItem(item) {
  const images = Array.isArray(item.images)
    ? item.images
        .map((image) => {
          const url = pickUrl(image?.url_list)
          if (!url) return null
          const livePhoto = pickUrl(image?.video?.play_addr?.url_list).replace('playwm', 'play')
          return {
            url,
            ...(livePhoto ? { live_photo_url: livePhoto } : {}),
          }
        })
        .filter(Boolean)
    : []

  let videoUrl = ''
  if (images.length === 0) {
    const play = pickUrl(item?.video?.play_addr?.url_list)
    videoUrl = play.replace('playwm', 'play')
  }
  const musicUrl = images.length ? pickUrl(item?.music?.play_url?.url_list) : ''

  return {
    title: String(item?.desc || '').trim(),
    video_url: videoUrl,
    music_url: musicUrl,
    cover_url: pickUrl(item?.video?.cover?.url_list),
    images,
    author: {
      uid: item?.author?.sec_uid || '',
      name: item?.author?.nickname || '',
      avatar: pickUrl(item?.author?.avatar_thumb?.url_list),
    },
  }
}

/**
 * 解析抖音分享链接。
 * @param {string} input 分享链接或包含链接的分享文案
 * @param {{ cookie?: string }} options 用户配置的完整 Cookie 请求头
 */
export async function parseDouyin(input, options = {}) {
  const userCookie = String(options.cookie || '').trim()
  let target
  try {
    target = new URL(input)
  } catch {
    const match = String(input).match(/https?:\/\/[^\s"'<>]+/i)
    if (!match) throw failure('请输入有效的分享链接', 'INVALID_LINK')
    try {
      target = new URL(match[0])
    } catch {
      throw failure('请输入有效的分享链接', 'INVALID_LINK')
    }
  }

  let cookie = await buildCookie(userCookie)
  const id = await resolveVideoId(target, cookie)
  let page = await loadSharePage(id, cookie)

  if (!page.item) {
    // ttwid 可能失效，刷新后重试一次
    ttwid = ''
    ttwidAt = 0
    const retryCookie = [withoutCookie(userCookie, 'ttwid'), await ensureTtwid(true)]
      .filter(Boolean)
      .join('; ')
    cookie = retryCookie
    page = await loadSharePage(id, cookie)
  }

  if (!page.item) {
    throw failure(filterMessage(page.filter) || '未获取到作品信息，请确认链接有效或稍后重试')
  }

  const raw = normalizeItem(page.item)
  if (!raw.video_url && raw.images.length === 0) {
    throw failure(filterMessage(page.filter) || '未解析到可下载的视频或图片')
  }
  return raw
}
