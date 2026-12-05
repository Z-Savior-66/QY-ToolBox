#!/usr/bin/env node
/**
 * 视频提取本地服务
 *
 * 浏览器无法直接跨域请求抖音、快手、B 站等平台，本脚本在本机启动
 * wujunwei928/parse-video 解析引擎，并代理媒体下载。链接、Cookie 和
 * 下载内容只在本机与平台之间流转，不经过第三方服务器。
 */
import { createServer } from 'node:http'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { get as httpGet } from 'node:http'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDouyin } from './extract/douyin.mjs'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOST = process.env.QINGYAN_EXTRACT_HOST || '127.0.0.1'
const PORT = Number(process.env.QINGYAN_EXTRACT_PORT || 3219)
const INTERNAL_PORT = Number(process.env.QINGYAN_EXTRACT_INTERNAL_PORT || 18790)
const PUBLIC_BASE = `http://${HOST}:${PORT}`
const BIN_NAME = process.platform === 'win32' ? 'parse-video.exe' : 'parse-video'
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const TOKEN_TTL = 2 * 60 * 60 * 1000
const MAX_BODY = 64 * 1024

/** 平台识别顺序：先匹配更长、更具体的域名 */
const PLATFORMS = [
  { key: 'douyin', label: '抖音', hosts: ['douyin.com', 'iesdouyin.com'], referer: 'https://www.douyin.com/' },
  {
    key: 'kuaishou',
    label: '快手',
    hosts: ['kuaishou.com', 'chenzhongtech.com', 'gifshow.com'],
    referer: 'https://www.kuaishou.com/',
  },
  { key: 'bilibili', label: '哔哩哔哩', hosts: ['bilibili.com', 'b23.tv'], referer: 'https://www.bilibili.com/' },
  {
    key: 'redbook',
    label: '小红书',
    hosts: ['xiaohongshu.com', 'xhslink.com', 'xhslink.cn', 'xhsurl.com', 'xhsurl.cn'],
    referer: 'https://www.xiaohongshu.com/',
  },
  { key: 'weibo', label: '微博', hosts: ['weibo.com', 'weibo.cn', 't.cn'], referer: 'https://weibo.com/' },
]

/** 直链媒体：按扩展名或响应类型识别，绕过平台解析引擎 */
const DIRECT_MEDIA_EXTENSIONS = {
  '.mp4': { kind: 'video', mime: 'video/mp4' },
  '.m4v': { kind: 'video', mime: 'video/mp4' },
  '.mov': { kind: 'video', mime: 'video/quicktime' },
  '.webm': { kind: 'video', mime: 'video/webm' },
  '.mkv': { kind: 'video', mime: 'video/x-matroska' },
  '.avi': { kind: 'video', mime: 'video/x-msvideo' },
  '.flv': { kind: 'video', mime: 'video/x-flv' },
  '.mp3': { kind: 'audio', mime: 'audio/mpeg' },
  '.m4a': { kind: 'audio', mime: 'audio/mp4' },
  '.aac': { kind: 'audio', mime: 'audio/aac' },
  '.wav': { kind: 'audio', mime: 'audio/wav' },
  '.flac': { kind: 'audio', mime: 'audio/flac' },
  '.ogg': { kind: 'audio', mime: 'audio/ogg' },
  '.jpg': { kind: 'image', mime: 'image/jpeg' },
  '.jpeg': { kind: 'image', mime: 'image/jpeg' },
  '.png': { kind: 'image', mime: 'image/png' },
  '.webp': { kind: 'image', mime: 'image/webp' },
  '.gif': { kind: 'image', mime: 'image/gif' },
  '.avif': { kind: 'image', mime: 'image/avif' },
  '.bmp': { kind: 'image', mime: 'image/bmp' },
}

const MIME_MEDIA = new Map(
  Object.entries(DIRECT_MEDIA_EXTENSIONS).map(([ext, info]) => [info.mime, { ...info, ext }]),
)

const mediaTokens = new Map()
let engine = null
let enginePort = 0
let engineHealth = null
let stopping = false

function sharedRoot() {
  if (process.env.QINGYAN_SHARED_ROOT) return process.env.QINGYAN_SHARED_ROOT
  if (process.platform === 'win32' && existsSync('D:\\KFGJ')) return 'D:\\KFGJ'
  return path.join(homedir(), '.qingyan-toolbox')
}

function configDir() {
  if (process.env.QINGYAN_EXTRACT_CONFIG_DIR) return process.env.QINGYAN_EXTRACT_CONFIG_DIR
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(homedir(), 'AppData', 'Roaming'), 'qingyan-toolbox')
  }
  if (process.platform === 'darwin') {
    return path.join(homedir(), 'Library', 'Application Support', 'qingyan-toolbox')
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'qingyan-toolbox')
}

const CONFIG_PATH =
  process.env.QINGYAN_EXTRACT_CONFIG || path.join(configDir(), 'extract-config.json')

function findBinary() {
  const candidates = [
    process.env.QINGYAN_EXTRACT_BIN,
    path.join(sharedRoot(), 'parse-video', BIN_NAME),
    path.join(PROJECT_ROOT, 'tools', 'parse-video', BIN_NAME),
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      if (statSync(candidate).isFile()) return candidate
    } catch {
      // 继续寻找下一个位置
    }
  }
  return null
}

function loadConfig() {
  const defaults = { douyinCookie: '', redbookCookie: '', weiboCookie: '' }
  try {
    const raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
    for (const key of Object.keys(defaults)) {
      if (typeof raw[key] === 'string') defaults[key] = raw[key]
    }
  } catch {
    // 首次运行或文件损坏时使用空配置
  }
  return defaults
}

let config = loadConfig()

function saveConfig(next) {
  mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
  writeFileSync(CONFIG_PATH, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 })
  config = next
}

function cookieFlags() {
  return {
    douyin: Boolean(config.douyinCookie),
    redbook: Boolean(config.redbookCookie),
    weibo: Boolean(config.weiboCookie),
  }
}

function log(message) {
  process.stdout.write(`[视频提取] ${message}\n`)
}

function logError(message) {
  process.stderr.write(`[视频提取] ${message}\n`)
}

function freePort(start) {
  return new Promise((resolve, reject) => {
    let port = start
    const tryPort = () => {
      const probe = createServer()
      probe.once('error', () => {
        if (port >= start + 20) {
          reject(new Error(`端口 ${start}-${start + 20} 均被占用`))
          return
        }
        port += 1
        tryPort()
      })
      probe.once('listening', () => {
        probe.close(() => resolve(port))
      })
      probe.listen(port, '127.0.0.1')
    }
    tryPort()
  })
}

function waitForHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = httpGet(
        { hostname: '127.0.0.1', port, path: '/api/v1/health', timeout: 1200 },
        (res) => {
          let body = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => {
            body += chunk
          })
          res.on('end', () => {
            try {
              const data = JSON.parse(body)
              if (res.statusCode === 200 && data.status === 'ok') {
                resolve(data)
                return
              }
            } catch {
              // 解析引擎尚未就绪
            }
            retry()
          })
        },
      )
      req.on('error', retry)
      req.on('timeout', () => req.destroy())
    }
    const retry = () => {
      if (Date.now() > deadline) {
        reject(new Error('解析引擎启动超时'))
        return
      }
      setTimeout(attempt, 250)
    }
    attempt()
  })
}

function engineEnv(port) {
  return {
    ...process.env,
    PARSE_VIDEO_ALLOW_FAKE_IP: '1',
    // 本地单人使用，放宽上游限速，避免连续解析被 429
    RATE_LIMIT_RPM: '900',
    PARSE_VIDEO_DOUYIN_COOKIE: config.douyinCookie,
    PARSE_VIDEO_REDBOOK_COOKIE: config.redbookCookie,
    PARSE_VIDEO_WEIBO_COOKIE: config.weiboCookie,
    GIN_MODE: 'release',
    PORT: String(port),
  }
}

async function startEngine() {
  const binary = findBinary()
  if (!binary) {
    throw new Error(
      '未找到解析引擎，请先运行 npm run extract:setup 完成一次性安装',
    )
  }
  enginePort = await freePort(INTERNAL_PORT)
  const child = spawn(binary, ['serve', '--port', String(enginePort)], {
    cwd: path.dirname(binary),
    env: engineEnv(enginePort),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  engine = child
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    const text = String(chunk).trim()
    if (text) log(`引擎 ${text}`)
  })
  child.stderr.on('data', (chunk) => {
    stderr = `${stderr}${chunk}`.slice(-8000)
  })
  child.on('exit', (code, signal) => {
    if (engine === child) engine = null
    if (!stopping) {
      logError(`解析引擎已退出（code=${code ?? 'null'}, signal=${signal ?? 'null'}）`)
      if (stderr.trim()) logError(stderr.trim())
    }
  })

  try {
    engineHealth = await waitForHealth(enginePort)
  } catch (error) {
    const detail = stderr.trim() ? `：${stderr.trim().split('\n').slice(-3).join(' ')}` : ''
    stopEngine()
    throw new Error(`${error.message}${detail}`)
  }
  log(`解析引擎已就绪，内部端口 ${enginePort}`)
}

function stopEngine() {
  const child = engine
  engine = null
  engineHealth = null
  if (!child || child.exitCode !== null) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL')
      } catch {
        // 进程已经退出
      }
      resolve()
    }, 3000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    try {
      child.kill('SIGTERM')
    } catch {
      clearTimeout(timer)
      resolve()
    }
  })
}

async function restartEngine() {
  await stopEngine()
  await startEngine()
}

function extractUrl(input) {
  const text = String(input)
  const match = text.match(/https?:\/\/[^\s"'<>]+/i)
  if (match) {
    const cleaned = match[0].replace(/[),.;，。；、）]+$/u, '')
    try {
      return new URL(cleaned)
    } catch {
      return null
    }
  }
  // 部分平台的新版分享文案会省略协议头
  const bare = text.match(/(?:[a-z0-9-]+\.)+(?:com|cn|tv)\/[^\s"'<>]+/i)
  if (!bare) return null
  const cleaned = bare[0].replace(/[),.;，。；、）]+$/u, '')
  try {
    const url = new URL(`https://${cleaned}`)
    const host = url.hostname.toLowerCase()
    const known = PLATFORMS.some((platform) =>
      platform.hosts.some((domain) => host === domain || host.endsWith(`.${domain}`)),
    )
    return known ? url : null
  } catch {
    return null
  }
}

function detectPlatform(url) {
  const host = url.hostname.toLowerCase()
  for (const platform of PLATFORMS) {
    for (const domain of platform.hosts) {
      if (host === domain || host.endsWith(`.${domain}`)) return platform
    }
  }
  return { key: 'generic', label: '通用链接', hosts: [], referer: undefined }
}

function sanitizeFileName(name, fallback = '视频') {
  const cleaned = String(name || '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
  const value = cleaned || fallback
  return value.slice(0, 120)
}

function extensionFromUrl(rawUrl, fallback) {
  try {
    const ext = path.extname(new URL(rawUrl).pathname).toLowerCase()
    if (/^\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|jpg|jpeg|png|webp|gif|avif)$/.test(ext)) {
      return ext
    }
  } catch {
    // 使用默认扩展名
  }
  return fallback
}

function extensionFromMime(contentType) {
  const mime = String(contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  return MIME_MEDIA.get(mime)?.ext || null
}

function directMediaKind(url) {
  const ext = path.extname(url.pathname).toLowerCase()
  return DIRECT_MEDIA_EXTENSIONS[ext] || null
}

/** 通过 HEAD / Range GET 探测无扩展名直链的媒体类型 */
async function sniffMedia(target) {
  for (const method of ['HEAD', 'GET']) {
    let response
    try {
      response = await fetch(target, {
        method,
        redirect: 'follow',
        headers: {
          'User-Agent': MOBILE_UA,
          Accept: '*/*',
          ...(method === 'GET' ? { Range: 'bytes=0-0' } : {}),
        },
        signal: AbortSignal.timeout(6000),
      })
    } catch {
      continue
    }
    if (method === 'GET') response.body?.cancel().catch(() => {})
    if (!response.ok) continue
    const info = MIME_MEDIA.get(
      String(response.headers.get('content-type') || '')
        .split(';')[0]
        .trim()
        .toLowerCase(),
    )
    if (info) {
      return { ...info, finalUrl: response.url || target }
    }
  }
  return null
}

function directFileName(target, kind) {
  const fallback = { video: '直链视频', audio: '直链音频', image: '直链图片' }[kind] || '直链媒体'
  let base = ''
  try {
    base = decodeURIComponent(path.basename(target.pathname))
  } catch {
    base = path.basename(target.pathname)
  }
  base = base.replace(/\.[a-z0-9]{1,6}$/i, '')
  return sanitizeFileName(base, fallback)
}

async function parseDirectMedia(target, preset = null) {
  let info = preset
  let finalUrl = target.toString()
  if (!info) {
    info = await sniffMedia(finalUrl)
    if (!info) return null
    finalUrl = info.finalUrl
  }
  let final
  try {
    final = new URL(finalUrl)
  } catch {
    final = target
    finalUrl = target.toString()
  }
  const title = directFileName(final, info.kind)
  const ext = extensionFromMime(info.mime) || extensionFromUrl(finalUrl, null)
  const raw = {
    title,
    author: { uid: '', name: '', avatar: '' },
  }
  if (info.kind === 'video') {
    raw.video_url = finalUrl
    if (ext) raw.video_ext = ext
  } else if (info.kind === 'audio') {
    raw.music_url = finalUrl
    if (ext) raw.music_ext = ext
  } else {
    raw.images = [{ url: finalUrl, ext: ext || '.jpg' }]
  }
  return raw
}

function registerMedia(rawUrl, filename, referer) {
  if (!rawUrl) return null
  const token = randomUUID().replace(/-/g, '')
  mediaTokens.set(token, {
    url: rawUrl,
    filename,
    referer,
    expiresAt: Date.now() + TOKEN_TTL,
  })
  return {
    directUrl: rawUrl,
    mediaUrl: `${PUBLIC_BASE}/media/${token}`,
    downloadUrl: `${PUBLIC_BASE}/download/${token}`,
    filename,
  }
}

function registerImage(image, index, platform) {
  if (typeof image === 'string') image = { url: image }
  if (!image || !image.url) return null
  const ext = extensionFromUrl(image.url, image.ext || '.jpg')
  const filename = `${String(index + 1).padStart(2, '0')}${ext}`
  const live = image.live_photo_url
    ? registerMedia(
        image.live_photo_url,
        `${String(index + 1).padStart(2, '0')}-live${extensionFromUrl(image.live_photo_url, '.mp4')}`,
        platform.referer,
      )
    : null
  return {
    ...registerMedia(image.url, filename, platform.referer),
    live,
  }
}

function normalizeResult(sourceUrl, raw) {
  const parsedUrl = extractUrl(sourceUrl)
  const platform = parsedUrl ? detectPlatform(parsedUrl) : { key: 'generic', label: '通用链接' }
  const title = (raw.title || '').trim() || `${platform.label}视频`
  const baseName = sanitizeFileName(title, platform.label)
  const images = Array.isArray(raw.images)
    ? raw.images.map((image, index) => registerImage(image, index, platform)).filter(Boolean)
    : []
  const video = raw.video_url
    ? registerMedia(
        raw.video_url,
        `${baseName}${extensionFromUrl(raw.video_url, raw.video_ext || '.mp4')}`,
        platform.referer,
      )
    : null
  const music = raw.music_url
    ? registerMedia(
        raw.music_url,
        `${baseName}${extensionFromUrl(raw.music_url, raw.music_ext || '.mp3')}`,
        platform.referer,
      )
    : null
  const cover = raw.cover_url
    ? registerMedia(
        raw.cover_url,
        `${baseName}-封面${extensionFromUrl(raw.cover_url, raw.cover_ext || '.jpg')}`,
        platform.referer,
      )
    : null

  if (!video && !music && images.length === 0) {
    throw new Error('未解析到可下载的视频、音频或图片')
  }

  return {
    platform: platform.key,
    platformLabel: platform.label,
    sourceUrl: sourceUrl.trim(),
    title,
    author: {
      uid: raw.author?.uid || '',
      name: raw.author?.name || '',
      avatar: raw.author?.avatar || '',
    },
    video,
    music,
    cover,
    images,
    parsedAt: Date.now(),
  }
}

function kuaishouEngineUrl(target) {
  const host = target.hostname.toLowerCase()
  if (!host.endsWith('gifshow.com') && !host.endsWith('chenzhongtech.com')) return ''
  const match = target.pathname.match(/^\/fw\/(?:photo|long-video)\/([^/]+)\/?$/)
  return match ? `https://www.kuaishou.com/short-video/${match[1]}` : ''
}

async function resolveWeiboShortLink(target) {
  try {
    const response = await fetch(target, {
      redirect: 'follow',
      headers: { 'User-Agent': MOBILE_UA },
      signal: AbortSignal.timeout(15000),
    })
    response.body?.cancel().catch(() => {})
    return response.url || target.toString()
  } catch {
    return target.toString()
  }
}

function xiaohongshuShortLink(target) {
  return ['xhslink.com', 'xhslink.cn', 'xhsurl.com', 'xhsurl.cn'].some(
    (domain) => target.hostname === domain || target.hostname.endsWith(`.${domain}`),
  )
}

async function resolveXiaohongshuShortLink(target) {
  const headers = { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml' }
  try {
    const response = await fetch(target, {
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(15000),
    })
    const location = response.headers.get('location')
    response.body?.cancel().catch(() => {})
    if (location) return new URL(location, target).toString()
  } catch {
    // 手动读取跳转失败时尝试完整跟随
  }
  try {
    const response = await fetch(target, {
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(15000),
    })
    response.body?.cancel().catch(() => {})
    const finalUrl = new URL(response.url)
    if (finalUrl.hostname.endsWith('xiaohongshu.com') && /\/(discovery\/item|explore)\//.test(finalUrl.pathname)) {
      return finalUrl.toString()
    }
  } catch {
    // 保留原链接，交给解析引擎处理
  }
  return target.toString()
}

async function xiaohongshuRestrictionHint(target) {
  try {
    const response = await fetch(target, {
      redirect: 'follow',
      headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(12000),
    })
    const finalUrl = response.url || ''
    const body = await response.text().catch(() => '')
    if (
      /\/404(?:[/?]|$)|website-login\/error/.test(finalUrl) ||
      body.includes('当前笔记暂时无法浏览') ||
      body.includes('当前网络存在风险')
    ) {
      return '该笔记被小红书限制访问（当前笔记暂时无法浏览或当前网络存在风险）。请先在浏览器中确认链接能否打开；仅登录可见的笔记需要配置 redbookCookie 后重试'
    }
    if (/website-login/.test(finalUrl)) {
      return '该笔记需要登录后才能查看，请配置 redbookCookie 后重试'
    }
  } catch {
    // 诊断请求失败时保留引擎返回的错误
  }
  return ''
}

async function engineInputFor(input, target, platform) {
  if (!target || !platform) return input
  if (platform.key === 'weibo' && (target.hostname === 't.cn' || target.hostname.endsWith('.t.cn'))) {
    return resolveWeiboShortLink(target)
  }
  if (platform.key === 'kuaishou') {
    return kuaishouEngineUrl(target) || input
  }
  if (platform.key === 'redbook' && xiaohongshuShortLink(target)) {
    return resolveXiaohongshuShortLink(target)
  }
  return input
}

async function parseWithEngine(url) {
  if (!engine) throw Object.assign(new Error('解析引擎未运行'), { code: 'ENGINE_OFFLINE' })
  const target = `http://127.0.0.1:${enginePort}/api/v1/parse?url=${encodeURIComponent(url)}`
  let response
  try {
    response = await fetch(target, { signal: AbortSignal.timeout(45000) })
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw Object.assign(new Error('平台响应超时，请稍后重试'), { code: 'TIMEOUT' })
    }
    throw Object.assign(new Error('无法连接解析引擎'), { code: 'ENGINE_OFFLINE' })
  }
  let body
  try {
    body = await response.json()
  } catch {
    throw Object.assign(new Error('解析引擎返回了无效数据'), { code: 'BAD_RESPONSE' })
  }
  if (!response.ok || body.status === 'error') {
    const message = body?.error?.message || body?.msg || '解析失败，请确认链接是否有效'
    throw Object.assign(new Error(message), {
      code: body?.error?.code || 'PARSE_FAILED',
      status: response.status,
    })
  }
  return body.data
}

function writeJson(res, status, data, origin) {
  const payload = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...corsHeaders(origin),
  })
  res.end(payload)
}

function allowedOrigin(origin) {
  if (!origin) return true
  const extra = (process.env.QINGYAN_EXTRACT_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (extra.includes(origin)) return true
  try {
    const parsed = new URL(origin)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]' ||
        parsed.hostname === '::1')
    )
  } catch {
    return false
  }
}

function corsHeaders(origin) {
  if (!origin || !allowedOrigin(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers':
      'Content-Length, Content-Range, Content-Disposition, Accept-Ranges',
    Vary: 'Origin',
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('请求内容过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
      } catch {
        reject(new Error('请求格式无效'))
      }
    })
    req.on('error', reject)
  })
}

function upstreamGet(url, headers, redirects = 5) {
  return new Promise((resolve, reject) => {
    let parsed
    try {
      parsed = new URL(url)
    } catch {
      reject(new Error('媒体地址无效'))
      return
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      reject(new Error('媒体地址协议不受支持'))
      return
    }
    const requester = parsed.protocol === 'https:' ? httpsRequest : httpRequest
    const req = requester(
      parsed,
      { method: 'GET', headers, timeout: 30000 },
      (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location &&
          redirects > 0
        ) {
          res.resume()
          let next
          try {
            next = new URL(res.headers.location, parsed).toString()
          } catch {
            reject(new Error('媒体重定向地址无效'))
            return
          }
          resolve(upstreamGet(next, headers, redirects - 1))
          return
        }
        resolve(res)
      },
    )
    req.on('timeout', () => req.destroy(new Error('媒体请求超时')))
    req.on('error', reject)
    req.end()
  })
}

async function serveMedia(req, res, token, download, origin) {
  const item = mediaTokens.get(token)
  if (!item || item.expiresAt < Date.now()) {
    mediaTokens.delete(token)
    writeJson(res, 404, { ok: false, error: { message: '下载链接已失效，请重新解析' } }, origin)
    return
  }
  const headers = {
    'User-Agent': MOBILE_UA,
    Accept: '*/*',
  }
  if (item.referer) headers.Referer = item.referer
  const range = req.headers.range
  if (range) headers.Range = range
  let upstream
  try {
    upstream = await upstreamGet(item.url, headers)
  } catch (error) {
    writeJson(res, 502, { ok: false, error: { message: `媒体下载失败：${error.message}` } }, origin)
    return
  }
  if (!upstream.statusCode || upstream.statusCode >= 400) {
    upstream.resume()
    writeJson(
      res,
      502,
      {
        ok: false,
        error: {
          message:
            upstream.statusCode === 403
              ? '平台拒绝了媒体请求，请尝试重新解析或配置对应平台 Cookie'
              : `媒体服务器返回 ${upstream.statusCode}`,
        },
      },
      origin,
    )
    return
  }
  const responseHeaders = {
    'Content-Type': upstream.headers['content-type'] || 'application/octet-stream',
    'Cache-Control': 'private, max-age=3600',
    ...corsHeaders(origin),
  }
  for (const name of ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
    if (upstream.headers[name]) responseHeaders[name] = upstream.headers[name]
  }
  if (download) {
    const asciiName = item.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
    responseHeaders['Content-Disposition'] =
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(item.filename)}`
  }
  res.writeHead(upstream.statusCode, responseHeaders)
  upstream.pipe(res)
  upstream.on('error', () => res.destroy())
}

async function handleRequest(req, res) {
  const origin = req.headers.origin
  const url = new URL(req.url || '/', PUBLIC_BASE)
  const pathname = url.pathname

  if (req.method === 'OPTIONS') {
    if (!allowedOrigin(origin)) {
      res.writeHead(403)
      res.end()
      return
    }
    res.writeHead(204, corsHeaders(origin))
    res.end()
    return
  }

  if (pathname === '/health' && req.method === 'GET') {
    writeJson(
      res,
      200,
      {
        ok: true,
        service: 'qingyan-video-extract',
        version: 1,
        engine: Boolean(engine && engineHealth),
        engineVersion: engineHealth?.version || '',
        platforms: engineHealth?.platforms || 0,
        cookies: cookieFlags(),
        configPath: CONFIG_PATH,
      },
      origin,
    )
    return
  }

  if (pathname === '/config' && req.method === 'GET') {
    writeJson(res, 200, { ok: true, cookies: cookieFlags() }, origin)
    return
  }

  if (pathname === '/config' && req.method === 'POST') {
    if (!allowedOrigin(origin)) {
      writeJson(res, 403, { ok: false, error: { message: '仅允许本机页面访问' } }, origin)
      return
    }
    const body = await readJsonBody(req)
    const next = { ...config }
    for (const [field, key] of [
      ['douyinCookie', 'douyinCookie'],
      ['redbookCookie', 'redbookCookie'],
      ['weiboCookie', 'weiboCookie'],
    ]) {
      if (typeof body[field] === 'string') next[key] = body[field].trim()
    }
    saveConfig(next)
    await restartEngine()
    writeJson(res, 200, { ok: true, cookies: cookieFlags() }, origin)
    return
  }

  if (pathname === '/platforms' && req.method === 'GET') {
    try {
      const response = await fetch(`http://127.0.0.1:${enginePort}/api/v1/platforms`, {
        signal: AbortSignal.timeout(5000),
      })
      const body = await response.json()
      writeJson(res, response.status, body, origin)
    } catch {
      writeJson(res, 503, { ok: false, error: { message: '解析引擎未运行' } }, origin)
    }
    return
  }

  if (pathname === '/parse' && req.method === 'POST') {
    if (!allowedOrigin(origin)) {
      writeJson(res, 403, { ok: false, error: { message: '仅允许本机页面访问' } }, origin)
      return
    }
    const body = await readJsonBody(req)
    const input = typeof body.url === 'string' ? body.url.trim() : ''
    if (!input || input.length > 4000) {
      writeJson(res, 400, { ok: false, error: { message: '请输入有效的分享链接' } }, origin)
      return
    }
    try {
      const target = extractUrl(input)
      const platform = target ? detectPlatform(target) : null
      const engineInput = await engineInputFor(input, target, platform)
      const direct = target ? directMediaKind(target) : null
      let raw
      if (direct && target) {
        raw = await parseDirectMedia(target, direct)
        if (!raw) {
          throw Object.assign(new Error('直链媒体无法访问，请确认地址有效'), {
            code: 'UNSUPPORTED_URL',
          })
        }
      } else if (platform?.key === 'douyin') {
        try {
          raw = await parseDouyin(target.toString(), { cookie: config.douyinCookie })
        } catch (nativeError) {
          if (nativeError.code === 'INVALID_LINK' || nativeError.code === 'UNSUPPORTED_URL') {
            throw nativeError
          }
          // 分享页不可用时仍尝试解析引擎，兼容已配置登录 Cookie 的情况
          try {
            raw = await parseWithEngine(engineInput)
          } catch {
            throw nativeError
          }
        }
      } else {
        try {
          raw = await parseWithEngine(engineInput)
        } catch (error) {
          if (platform?.key === 'redbook') {
            const hint = await xiaohongshuRestrictionHint(engineInput)
            if (hint) throw Object.assign(new Error(hint), { code: 'PARSE_FAILED' })
          }
          // 通用链接可能是无扩展名的直链媒体，引擎失败后再探测一次
          if (!target || platform?.key !== 'generic') throw error
          raw = await parseDirectMedia(target)
          if (!raw) throw error
        }
      }
      writeJson(res, 200, { ok: true, data: normalizeResult(input, raw) }, origin)
    } catch (error) {
      const status = error.code === 'RATE_LIMITED' ? 429 : error.code === 'ENGINE_OFFLINE' ? 503 : 422
      writeJson(
        res,
        status,
        {
          ok: false,
          error: {
            code: error.code || 'PARSE_FAILED',
            message: error.message || '解析失败',
          },
        },
        origin,
      )
    }
    return
  }

  const mediaMatch = pathname.match(/^\/(media|download)\/([a-f0-9]{32})$/)
  if (mediaMatch && req.method === 'GET') {
    await serveMedia(req, res, mediaMatch[2], mediaMatch[1] === 'download', origin)
    return
  }

  writeJson(res, 404, { ok: false, error: { message: '接口不存在' } }, origin)
}

const server = createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    if (!res.headersSent) {
      writeJson(res, 500, { ok: false, error: { message: error.message || '服务内部错误' } }, req.headers.origin)
    } else {
      res.destroy()
    }
  })
})

server.on('error', (error) => {
  logError(
    error.code === 'EADDRINUSE'
      ? `端口 ${PORT} 已被占用，请关闭占用进程或通过 QINGYAN_EXTRACT_PORT 指定其他端口`
      : `本地服务启动失败：${error.message}`,
  )
  stopping = true
  stopEngine().finally(() => process.exit(1))
})

async function main() {
  const binary = findBinary()
  if (!binary) {
    logError('未找到解析引擎。')
    logError('请先运行：npm run extract:setup')
    process.exitCode = 1
    return
  }
  try {
    await startEngine()
  } catch (error) {
    logError(error.message)
    process.exitCode = 1
    return
  }

  server.listen(PORT, HOST, () => {
    const flags = cookieFlags()
    const enabled = [flags.douyin && '抖音', flags.redbook && '小红书', flags.weibo && '微博'].filter(Boolean)
    log(`服务地址：${PUBLIC_BASE}`)
    log(`解析引擎：${binary}`)
    log(`已配置 Cookie：${enabled.length ? enabled.join(' / ') : '无（公开内容无需登录）'}`)
    log('在工具箱中打开「视频提取」即可使用，按 Ctrl+C 停止。')
  })
}

async function shutdown() {
  if (stopping) return
  stopping = true
  log('正在停止…')
  server.close()
  await stopEngine()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('uncaughtException', (error) => {
  logError(`未捕获错误：${error.message}`)
})
process.on('unhandledRejection', (error) => {
  logError(`未处理异常：${error instanceof Error ? error.message : String(error)}`)
})

main()
