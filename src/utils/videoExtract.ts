import { saveAs } from 'file-saver'
import JSZip from 'jszip'
import type { ExtractPlatform } from './extractFeatures'
import {
  EXTRACT_PLATFORM_HOSTS,
  isLocalExtractPage,
  REMOTE_EXTRACT_SERVICE_URL,
} from './extractFeatures'

export const DEFAULT_EXTRACT_SERVICE_URL = 'http://127.0.0.1:3219'
const SERVICE_URL_KEY = 'qingyan-toolbox:extract-service-url'

function defaultServiceUrl(): string {
  return REMOTE_EXTRACT_SERVICE_URL || DEFAULT_EXTRACT_SERVICE_URL
}

function isLoopbackService(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]'
    )
  } catch {
    return false
  }
}

export interface MediaAsset {
  directUrl: string
  mediaUrl: string
  downloadUrl: string
  filename: string
}

export interface ExtractImage extends MediaAsset {
  live: MediaAsset | null
}

export interface ExtractAuthor {
  uid: string
  name: string
  avatar: string
}

export interface ExtractResult {
  platform: ExtractPlatform | string
  platformLabel: string
  sourceUrl: string
  title: string
  author: ExtractAuthor
  video: MediaAsset | null
  music: MediaAsset | null
  cover: MediaAsset | null
  images: ExtractImage[]
  parsedAt: number
}

export interface ExtractCookieFlags {
  douyin: boolean
  redbook: boolean
  weibo: boolean
}

export interface ExtractServiceStatus {
  ok: boolean
  service: string
  version: number
  engine: boolean
  engineVersion: string
  platforms: number
  cookies: ExtractCookieFlags
  configPath: string
}

export interface ExtractCookieInput {
  douyinCookie?: string
  redbookCookie?: string
  weiboCookie?: string
}

export interface DownloadProgress {
  received: number
  total: number
}

export class ExtractServiceError extends Error {
  code: string
  status: number

  constructor(message: string, code = 'PARSE_FAILED', status = 0) {
    super(message)
    this.name = 'ExtractServiceError'
    this.code = code
    this.status = status
  }
}

export function normalizeServiceUrl(input: string): string {
  const value = input.trim() || defaultServiceUrl()
  const withScheme = /^https?:\/\//i.test(value) ? value : `http://${value}`
  try {
    const parsed = new URL(withScheme)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return defaultServiceUrl()
    }
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return defaultServiceUrl()
  }
}

export function getServiceUrl(): string {
  try {
    const saved = localStorage.getItem(SERVICE_URL_KEY)
    if (!saved) return defaultServiceUrl()
    const normalized = normalizeServiceUrl(saved)
    // 线上页面忽略遗留的本机地址，避免旧的调试配置把请求发到用户自己的 127.0.0.1
    if (!isLocalExtractPage() && isLoopbackService(normalized)) return defaultServiceUrl()
    return normalized
  } catch {
    return defaultServiceUrl()
  }
}

export function setServiceUrl(url: string): string {
  const normalized = normalizeServiceUrl(url)
  try {
    localStorage.setItem(SERVICE_URL_KEY, normalized)
  } catch {
    // 存储不可用时仅当前会话有效
  }
  return normalized
}

export async function checkService(url: string): Promise<ExtractServiceStatus | null> {
  try {
    const response = await fetch(`${url}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    const data = (await response.json()) as ExtractServiceStatus
    return data.ok && data.engine ? data : null
  } catch {
    return null
  }
}

export async function fetchCookieFlags(url: string): Promise<ExtractCookieFlags | null> {
  try {
    const response = await fetch(`${url}/config`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return null
    const data = (await response.json()) as { ok?: boolean; cookies?: ExtractCookieFlags }
    return data.ok && data.cookies ? data.cookies : null
  } catch {
    return null
  }
}

export async function saveCookies(
  url: string,
  input: ExtractCookieInput,
): Promise<ExtractCookieFlags> {
  let response: Response
  try {
    response = await fetch(`${url}/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(30000),
    })
  } catch {
    throw new ExtractServiceError('无法连接解析服务，请稍后重试', 'ENGINE_OFFLINE')
  }
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean
    cookies?: ExtractCookieFlags
    error?: { message?: string; code?: string }
  }
  if (!response.ok || !data.ok || !data.cookies) {
    throw new ExtractServiceError(
      data.error?.message || '保存 Cookie 失败',
      data.error?.code || 'CONFIG_FAILED',
      response.status,
    )
  }
  return data.cookies
}

export async function parseVideo(
  serviceUrl: string,
  input: string,
  signal?: AbortSignal,
): Promise<ExtractResult> {
  let response: Response
  try {
    response = await fetch(`${serviceUrl}/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: input }),
      signal: signal ?? AbortSignal.timeout(60000),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ExtractServiceError('已取消解析', 'CANCELED')
    }
    throw new ExtractServiceError('无法连接解析服务，请稍后重试', 'ENGINE_OFFLINE')
  }
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean
    data?: ExtractResult
    error?: { message?: string; code?: string }
  }
  if (!response.ok || !data.ok || !data.data) {
    throw new ExtractServiceError(
      data.error?.message || '解析失败，请确认链接是否有效',
      data.error?.code || 'PARSE_FAILED',
      response.status,
    )
  }
  return data.data
}

const SCHEMELESS_URL = /(?:[a-z0-9-]+\.)+(?:com|cn|tv)\/[^\s"'<>]+/i

function platformHost(host: string): boolean {
  return Object.values(EXTRACT_PLATFORM_HOSTS).some((domains) =>
    domains.some((domain) => host === domain || host.endsWith(`.${domain}`)),
  )
}

export function extractFirstUrl(text: string): URL | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i)
  if (match) {
    const cleaned = match[0].replace(/[),.;，。；、）]+$/u, '')
    try {
      return new URL(cleaned)
    } catch {
      return null
    }
  }
  // 小红书等平台的新版分享文案会省略协议头
  const bare = text.match(SCHEMELESS_URL)
  if (!bare) return null
  const cleaned = bare[0].replace(/[),.;，。；、）]+$/u, '')
  try {
    const url = new URL(`https://${cleaned}`)
    return platformHost(url.hostname.toLowerCase()) ? url : null
  } catch {
    return null
  }
}

export function guessPlatform(text: string): ExtractPlatform | null {
  const url = extractFirstUrl(text)
  if (!url) return null
  const host = url.hostname.toLowerCase()
  for (const [key, domains] of Object.entries(EXTRACT_PLATFORM_HOSTS)) {
    for (const domain of domains) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        return key as ExtractPlatform
      }
    }
  }
  return 'generic'
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value >= 100 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`
}

interface SaveFilePickerOptions {
  suggestedName?: string
  types?: Array<{ description?: string; accept: Record<string, string[]> }>
}

interface WritableFileStream {
  write(data: BufferSource | Blob | string): Promise<void>
  close(): Promise<void>
  abort?(): Promise<void>
}

interface FileHandleLike {
  createWritable(): Promise<WritableFileStream>
}

type SaveFilePicker = (options: SaveFilePickerOptions) => Promise<FileHandleLike>

function filePicker(): SaveFilePicker | null {
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  return typeof picker === 'function' ? picker.bind(window) : null
}

function mimeFor(filename: string): string {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase()
  const mimes: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
  }
  return mimes[ext] || 'application/octet-stream'
}

/** 流式下载：优先使用文件系统访问 API，避免大视频占用内存 */
export async function downloadAsset(
  asset: MediaAsset,
  onProgress: (progress: DownloadProgress) => void = () => {},
  signal?: AbortSignal,
  usePicker = true,
): Promise<'saved' | 'canceled'> {
  const picker = usePicker ? filePicker() : null
  let handle: FileHandleLike | null = null
  if (picker) {
    try {
      const ext = asset.filename.slice(asset.filename.lastIndexOf('.'))
      handle = await picker({
        suggestedName: asset.filename,
        types: [
          {
            description: '媒体文件',
            accept: { [mimeFor(asset.filename)]: [ext || '.bin'] },
          },
        ],
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'canceled'
      // 权限或环境不支持时回退为浏览器下载
    }
  }

  let response: Response
  try {
    response = await fetch(asset.downloadUrl, { signal, cache: 'no-store' })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'canceled'
    throw new ExtractServiceError('下载失败，请确认解析服务可用后重试', 'DOWNLOAD_FAILED')
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: { message?: string } }
    throw new ExtractServiceError(data.error?.message || '下载链接已失效，请重新解析', 'DOWNLOAD_FAILED')
  }

  const total = Number(response.headers.get('Content-Length')) || 0
  const contentType = response.headers.get('Content-Type') || mimeFor(asset.filename)
  const reader = response.body?.getReader()
  if (!reader) throw new ExtractServiceError('当前浏览器不支持流式下载', 'DOWNLOAD_FAILED')

  if (handle) {
    const writable = await handle.createWritable()
    try {
      let received = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        await writable.write(value)
        received += value.byteLength
        onProgress({ received, total })
      }
      await writable.close()
      return 'saved'
    } catch (error) {
      if (writable.abort) {
        try {
          await writable.abort()
        } catch {
          // 写入已结束时忽略
        }
      }
      if (error instanceof DOMException && error.name === 'AbortError') return 'canceled'
      throw error
    }
  }

  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    onProgress({ received, total })
  }
  saveAs(new Blob(chunks, { type: contentType }), asset.filename)
  return 'saved'
}

/** 将图集打包为 ZIP，保持解析结果的原始顺序 */
export async function zipImages(
  assets: MediaAsset[],
  zipName: string,
  onProgress: (completed: number, total: number) => void = () => {},
  signal?: AbortSignal,
): Promise<void> {
  const zip = new JSZip()
  const used = new Set<string>()
  for (let index = 0; index < assets.length; index += 1) {
    const asset = assets[index]
    const response = await fetch(asset.downloadUrl, { cache: 'no-store', signal })
    if (!response.ok) {
      throw new ExtractServiceError(`第 ${index + 1} 张图片下载失败`, 'DOWNLOAD_FAILED')
    }
    let name = asset.filename
    if (used.has(name)) {
      const dot = name.lastIndexOf('.')
      name = dot > 0 ? `${name.slice(0, dot)}-${index + 1}${name.slice(dot)}` : `${name}-${index + 1}`
    }
    used.add(name)
    zip.file(name, await response.blob())
    onProgress(index + 1, assets.length)
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  saveAs(blob, zipName)
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(area)
  if (!ok) throw new Error('复制失败')
}
