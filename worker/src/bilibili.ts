/**
 * 哔哩哔哩公开视频解析
 *
 * B 站网页与 REST 接口对机房出口 IP 统一返回 412，因此改用 App 端 gRPC 接口
 * （grpc.biliapi.net）。ViewUnite 取标题、封面、UP 主与完整分页表，
 * PlayView 取合并流（匿名最高 360P）。番剧同样被地区限制拦截，只能给出明确提示。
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
const MAX_REDIRECTS = 5
const GRPC_HOST = 'https://grpc.biliapi.net/'
const APP_UA =
  'Mozilla/5.0 BiliDroid/8.0.0 (bbcallen@gmail.com) os/android model/NOH-AN01 ' +
  'mobi_app/android build/8000200 channel/master innerVer/8000210 osVer/12 ' +
  'network/2 grpc-java-cronet/1.36.1'

/**
 * x-bili-metadata-bin 是 App 请求的身份信息（protobuf 后 base64）。
 * 缺失时服务端直接拒绝，因此必须固定携带。
 */
const GRPC_META = base64([
  ...pbString(2, 'android'),
  ...pbString(3, 'android'),
  ...pbVarint(4, 8000200),
  ...pbString(5, 'master'),
  ...pbString(7, 'android'),
])

/** 播放清晰度上限：匿名请求只提供 360P，取 80（1080P）让服务端回落到可用的最高档 */
const QN = 80

interface GrpcNode {
  f: number
  v?: number
  s?: string
  sub?: GrpcNode[]
}

interface VideoMeta {
  aid: number
  bvid: string
  title: string
  cover: string
  author: { uid: string; name: string; avatar: string }
  pages: { cid: number; part: string }[]
}

export function isBilibiliHost(hostname: string): boolean {
  return matchHost(hostname, HOSTS)
}

function varint(value: number): number[] {
  const out: number[] = []
  let rest = Math.max(0, Math.floor(value))
  while (rest > 0x7f) {
    out.push((rest & 0x7f) | 0x80)
    rest = Math.floor(rest / 128)
  }
  out.push(rest)
  return out
}

function pbVarint(field: number, value: number): number[] {
  return [...varint((field << 3) | 0), ...varint(value)]
}

function pbString(field: number, value: string): number[] {
  const bytes = [...new TextEncoder().encode(value)]
  return [...varint((field << 3) | 2), ...varint(bytes.length), ...bytes]
}

/** gRPC 帧头为 1 字节压缩标志 + 4 字节大端长度 */
function grpcFrame(message: number[]): Uint8Array {
  const out = new Uint8Array(5 + message.length)
  new DataView(out.buffer).setUint32(1, message.length)
  out.set(message, 5)
  return out
}

function base64(bytes: number[]): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

function readVarint(bytes: Uint8Array, start: number): [number, number] {
  let value = 0
  let scale = 0
  let pos = start
  while (pos < bytes.length) {
    const byte = bytes[pos]
    pos += 1
    value += (byte & 0x7f) * Math.pow(2, scale)
    scale += 7
    if (!(byte & 0x80)) break
  }
  return [value, pos]
}

/**
 * 判断 length-delimited 字段是否为字符串。
 * protobuf 的标签与长度字节都小于 0x20，而 UTF-8 中文首字节不小于 0xE0，
 * 因此含控制字符即可判定为嵌套消息。
 */
function asText(bytes: Uint8Array): string {
  for (const byte of bytes) if (byte < 0x20) return ''
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return text.length >= 2 ? text : ''
  } catch {
    return ''
  }
}

function parseMessage(bytes: Uint8Array, depth = 0): GrpcNode[] {
  const nodes: GrpcNode[] = []
  let pos = 0
  while (pos < bytes.length && depth < 14) {
    let key: number
    ;[key, pos] = readVarint(bytes, pos)
    const field = key >> 3
    const wire = key & 7
    if (!field) break

    if (wire === 0) {
      let value: number
      ;[value, pos] = readVarint(bytes, pos)
      nodes.push({ f: field, v: value })
    } else if (wire === 2) {
      let length: number
      ;[length, pos] = readVarint(bytes, pos)
      if (pos + length > bytes.length) break
      const slice = bytes.subarray(pos, pos + length)
      pos += length
      const text = asText(slice)
      nodes.push(text ? { f: field, s: text } : { f: field, sub: parseMessage(slice, depth + 1) })
    } else if (wire === 5) {
      pos += 4
    } else if (wire === 1) {
      pos += 8
    } else {
      break
    }
  }
  return nodes
}

const first = (nodes: GrpcNode[], field: number) => nodes.find((node) => node.f === field)
const all = (nodes: GrpcNode[], field: number) => nodes.filter((node) => node.f === field)
const num = (nodes: GrpcNode[], field: number) => first(nodes, field)?.v
const str = (nodes: GrpcNode[], field: number) => first(nodes, field)?.s
const message = (nodes: GrpcNode[], field: number) => first(nodes, field)?.sub ?? []

function grpcFailure(status: string, detail?: string | null): ExtractError {
  if (status === '2' && detail === '-404') return new ExtractError('该视频不存在或已被删除')
  if (status === '2' && detail === '-403') return new ExtractError('该视频暂无访问权限')
  if (status === '2' && detail === '-412') {
    return new ExtractError('请求被 B 站风控拦截，请稍后重试', 'RATE_LIMITED')
  }
  return new ExtractError('B 站接口暂时不可用，请稍后重试')
}

async function grpcCall(method: string, message: number[]): Promise<GrpcNode[]> {
  let response: Response
  try {
    response = await fetch(`${GRPC_HOST}${method}`, {
      method: 'POST',
      headers: {
        'User-Agent': APP_UA,
        'Content-Type': 'application/grpc',
        TE: 'trailers',
        'x-bili-metadata-bin': GRPC_META,
      },
      body: grpcFrame(message),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ExtractError('无法连接 B 站，请稍后重试')
  }

  const body = new Uint8Array(await response.arrayBuffer())
  const status = response.headers.get('grpc-status')
  if (body.length < 6) {
    throw grpcFailure(status ?? '', response.headers.get('grpc-message'))
  }
  const length = new DataView(body.buffer, body.byteOffset).getUint32(1)
  return parseMessage(body.subarray(5, 5 + length))
}

function videoIdFromUrl(target: URL): { bvid: string; aid: string; page: number } {
  const page = Math.max(1, Number(target.searchParams.get('p')) || 1)
  const bv = target.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/)
  if (bv) return { bvid: bv[1], aid: '', page }
  const av = target.pathname.match(/\/video\/av(\d+)/i)
  if (av) return { bvid: '', aid: av[1], page }
  return { bvid: '', aid: '', page }
}

function bangumiIdFromUrl(target: URL): { epId: string; seasonId: string } {
  const ep = target.pathname.match(/\/bangumi\/play\/ep(\d+)/i)
  if (ep) return { epId: ep[1], seasonId: '' }
  const ss = target.pathname.match(/\/bangumi\/play\/ss(\d+)/i)
  if (ss) return { epId: '', seasonId: ss[1] }
  return { epId: '', seasonId: '' }
}

/** b23.tv 短链只跟随跳转，直到落到作品页或番剧页 */
async function resolveShortLink(target: URL): Promise<URL> {
  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const id = videoIdFromUrl(current)
    const bangumi = bangumiIdFromUrl(current)
    if (id.bvid || id.aid || bangumi.epId || bangumi.seasonId) return current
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

async function fetchVideoMeta(bvid: string, aid: string): Promise<VideoMeta> {
  const request = bvid ? pbString(2, bvid) : pbVarint(1, Number(aid))
  const fields = await grpcCall('bilibili.app.viewunite.v1.View/View', request)

  // 顶层 2 为视频基础信息，4 为 UP 主信息，6.2 下为完整分页表
  const base = message(fields, 2)
  const owner = message(fields, 4)
  const pages = all(message(message(fields, 6), 2), 5).map((node) => ({
    cid: num(node.sub ?? [], 1) ?? 0,
    part: str(node.sub ?? [], 2) ?? '',
  }))

  const realAid = num(base, 1) ?? 0
  if (!realAid || pages.length === 0) {
    throw new ExtractError('未获取到该视频的信息，可能已被删除或限制访问')
  }

  return {
    aid: realAid,
    bvid: str(base, 5) || bvid,
    title: String(str(base, 10) ?? '').trim(),
    cover: normalizeUrl(str(base, 8)),
    author: {
      uid: num(owner, 12) ? String(num(owner, 12)) : '',
      name: String(str(owner, 3) ?? ''),
      avatar: normalizeUrl(str(owner, 11)),
    },
    pages,
  }
}

/**
 * PlayView 返回的流按清晰度分组，只有一档带分片地址。
 * 分片地址位于 stream → 3（分段流）→ 1（分段信息）→ 4（url）。
 */
async function fetchVideoUrl(aid: number, cid: number): Promise<string> {
  const request = [
    ...pbVarint(1, aid),
    ...pbVarint(2, cid),
    ...pbVarint(3, QN),
    ...pbVarint(4, 0),
    ...pbVarint(5, 0),
    ...pbVarint(6, 0),
    ...pbVarint(7, 0),
    ...pbVarint(8, 1),
  ]
  const fields = await grpcCall('bilibili.app.playurl.v1.PlayURL/PlayView', request)
  const videoInfo = message(fields, 1)

  for (const stream of all(videoInfo, 5)) {
    for (const segment of all(message(stream.sub ?? [], 3), 1)) {
      const url = normalizeUrl(str(segment.sub ?? [], 4))
      if (url) return url.replace(/^http:/, 'https:')
    }
  }
  throw new ExtractError('未能获取播放地址，该视频可能需要登录或大会员')
}

function parseBangumi(): never {
  // 番剧接口按地区下发，机房出口 IP 不在开放地区，无法取得播放地址
  throw new ExtractError(
    '番剧受地区限制，当前解析服务无法获取播放地址，请使用普通视频链接',
    'RESTRICTED',
  )
}

export async function parseBilibili(input: string): Promise<ParsedMedia> {
  const target = extractUrl(input)
  if (!isBilibiliHost(target.hostname)) {
    throw new ExtractError('该链接不是 B 站视频链接', 'UNSUPPORTED_URL')
  }

  const resolved = await resolveShortLink(target)
  const bangumi = bangumiIdFromUrl(resolved)
  if (bangumi.epId || bangumi.seasonId) return parseBangumi()

  const { bvid, aid, page } = videoIdFromUrl(resolved)
  if (!bvid && !aid) {
    throw new ExtractError('未能从链接中识别 B 站视频，请确认链接完整', 'INVALID_LINK')
  }

  const meta = await fetchVideoMeta(bvid, aid)
  const current = meta.pages[Math.min(page - 1, meta.pages.length - 1)]
  if (!current?.cid) throw new ExtractError('未能获取该视频的分页信息')

  const videoUrl = await fetchVideoUrl(meta.aid, current.cid)
  const titleParts = [meta.title, current.part]
    .map((part) => part.trim())
    .filter((part, index, list) => part && list.indexOf(part) === index)

  return {
    canonicalUrl: `https://www.bilibili.com/video/${meta.bvid}`,
    title: titleParts.join(' '),
    video_url: videoUrl,
    music_url: '',
    cover_url: meta.cover,
    images: [],
    author: meta.author,
    // 直链按 platform=android 签名，带上网页 Referer 会被 CDN 判定为盗链并返回 403
    referer: '',
  }
}
