/**
 * 通用直链媒体解析
 *
 * 线上版只支持直链媒体（视频、音频、图片），不抓取任意网页。
 * 有扩展名时直接按扩展名判断；没有扩展名时通过 HEAD / Range GET 嗅探
 * 响应类型。为避免 Worker 被当作内网探测器，拒绝本地与私有网段地址。
 */

import {
  ExtractError,
  MOBILE_UA,
  extractUrl,
  isBlockedHost,
  type ParsedMedia,
} from './shared'

type MediaKind = 'video' | 'audio' | 'image'

interface MediaInfo {
  kind: MediaKind
  ext: string
  mime: string
}

const DIRECT_MEDIA: Record<string, MediaInfo> = {
  '.mp4': { kind: 'video', ext: '.mp4', mime: 'video/mp4' },
  '.m4v': { kind: 'video', ext: '.m4v', mime: 'video/mp4' },
  '.mov': { kind: 'video', ext: '.mov', mime: 'video/quicktime' },
  '.webm': { kind: 'video', ext: '.webm', mime: 'video/webm' },
  '.mkv': { kind: 'video', ext: '.mkv', mime: 'video/x-matroska' },
  '.avi': { kind: 'video', ext: '.avi', mime: 'video/x-msvideo' },
  '.flv': { kind: 'video', ext: '.flv', mime: 'video/x-flv' },
  '.mp3': { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg' },
  '.m4a': { kind: 'audio', ext: '.m4a', mime: 'audio/mp4' },
  '.aac': { kind: 'audio', ext: '.aac', mime: 'audio/aac' },
  '.wav': { kind: 'audio', ext: '.wav', mime: 'audio/wav' },
  '.flac': { kind: 'audio', ext: '.flac', mime: 'audio/flac' },
  '.ogg': { kind: 'audio', ext: '.ogg', mime: 'audio/ogg' },
  '.jpg': { kind: 'image', ext: '.jpg', mime: 'image/jpeg' },
  '.jpeg': { kind: 'image', ext: '.jpg', mime: 'image/jpeg' },
  '.png': { kind: 'image', ext: '.png', mime: 'image/png' },
  '.webp': { kind: 'image', ext: '.webp', mime: 'image/webp' },
  '.gif': { kind: 'image', ext: '.gif', mime: 'image/gif' },
  '.avif': { kind: 'image', ext: '.avif', mime: 'image/avif' },
  '.bmp': { kind: 'image', ext: '.bmp', mime: 'image/bmp' },
}

const MIME_MEDIA: Record<string, MediaInfo> = {}
for (const info of Object.values(DIRECT_MEDIA)) {
  // 同一 MIME 对应多个扩展名时保留先出现的规范扩展名
  if (!MIME_MEDIA[info.mime]) MIME_MEDIA[info.mime] = info
}

function extensionOf(pathname: string): string {
  const dot = pathname.lastIndexOf('.')
  if (dot <= pathname.lastIndexOf('/')) return ''
  const ext = pathname.slice(dot).toLowerCase()
  return DIRECT_MEDIA[ext] ? ext : ''
}

async function sniffMedia(
  target: URL,
): Promise<{ info: MediaInfo; finalUrl: string } | null> {
  for (const method of ['HEAD', 'GET'] as const) {
    let response: Response
    try {
      response = await fetch(target.toString(), {
        method,
        redirect: 'follow',
        headers: {
          'User-Agent': MOBILE_UA,
          Accept: '*/*',
          ...(method === 'GET' ? { Range: 'bytes=0-0' } : {}),
        },
        signal: AbortSignal.timeout(8000),
      })
    } catch {
      continue
    }
    if (method === 'GET') response.body?.cancel().catch(() => {})
    if (!response.ok) continue

    const mime = String(response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase()
    const info = MIME_MEDIA[mime]
    if (info) return { info, finalUrl: response.url || target.toString() }
  }
  return null
}

function directFileName(target: URL, kind: MediaKind): string {
  const fallback = { video: '直链视频', audio: '直链音频', image: '直链图片' }[kind]
  let base = ''
  try {
    base = decodeURIComponent(target.pathname.split('/').pop() || '')
  } catch {
    base = target.pathname.split('/').pop() || ''
  }
  base = base.replace(/\.[a-z0-9]{1,6}$/i, '')
  return base || fallback
}

export async function parseGeneric(input: string): Promise<ParsedMedia> {
  const target = extractUrl(input)
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new ExtractError('仅支持 http 或 https 链接', 'UNSUPPORTED_URL')
  }
  if (isBlockedHost(target.hostname)) {
    throw new ExtractError('不支持本地或内网地址', 'UNSUPPORTED_URL')
  }
  if (/\.m3u8?$/i.test(target.pathname)) {
    throw new ExtractError('暂不支持 HLS（m3u8）分片流', 'UNSUPPORTED_URL')
  }

  const ext = extensionOf(target.pathname)
  let info = ext ? DIRECT_MEDIA[ext] : null
  let finalUrl = target.toString()
  if (!info) {
    const sniffed = await sniffMedia(target)
    if (!sniffed) {
      throw new ExtractError(
        '该链接不是可下载的直链媒体，通用链接仅支持视频、音频、图片直链',
        'UNSUPPORTED_URL',
      )
    }
    info = sniffed.info
    finalUrl = sniffed.finalUrl
  }

  let finalTarget: URL
  try {
    finalTarget = new URL(finalUrl)
  } catch {
    finalTarget = target
    finalUrl = target.toString()
  }
  if (isBlockedHost(finalTarget.hostname)) {
    throw new ExtractError('不支持本地或内网地址', 'UNSUPPORTED_URL')
  }

  const result: ParsedMedia = {
    canonicalUrl: finalUrl,
    title: directFileName(finalTarget, info.kind),
    video_url: '',
    music_url: '',
    cover_url: '',
    images: [],
    author: { uid: '', name: '', avatar: '' },
    referer: '',
  }

  if (info.kind === 'video') {
    result.video_url = finalUrl
    result.video_ext = info.ext
  } else if (info.kind === 'audio') {
    result.music_url = finalUrl
    result.music_ext = info.ext
  } else {
    result.images = [{ url: finalUrl, ext: info.ext }]
  }
  return result
}
