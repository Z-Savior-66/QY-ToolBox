import { BookOpen, Link2, MessageCircle, MonitorPlay, Music2, Video } from 'lucide-vue-next'
import type { Component } from 'vue'

export type ExtractPlatform =
  | 'douyin'
  | 'kuaishou'
  | 'bilibili'
  | 'xiaohongshu'
  | 'weibo'
  | 'generic'

export interface ExtractFeature {
  key: ExtractPlatform
  labelKey: string
  icon: Component
}

/** 视频解析侧边栏项，顺序与占位分组保持一致 */
export const EXTRACT_FEATURES: ExtractFeature[] = [
  { key: 'douyin', labelKey: 'extract.douyin', icon: Music2 },
  { key: 'kuaishou', labelKey: 'extract.kuaishou', icon: Video },
  { key: 'bilibili', labelKey: 'extract.bilibili', icon: MonitorPlay },
  { key: 'xiaohongshu', labelKey: 'extract.xiaohongshu', icon: BookOpen },
  { key: 'weibo', labelKey: 'extract.weibo', icon: MessageCircle },
  { key: 'generic', labelKey: 'extract.generic', icon: Link2 },
]

export const EXTRACT_PLATFORM_HOSTS: Record<Exclude<ExtractPlatform, 'generic'>, string[]> = {
  douyin: ['douyin.com', 'iesdouyin.com'],
  kuaishou: ['kuaishou.com', 'chenzhongtech.com', 'gifshow.com'],
  bilibili: ['bilibili.com', 'b23.tv'],
  xiaohongshu: ['xiaohongshu.com', 'xhslink.com', 'xhslink.cn', 'xhsurl.com', 'xhsurl.cn'],
  weibo: ['weibo.com', 'weibo.cn', 't.cn'],
}

export function featureByKey(key: string): ExtractFeature {
  return EXTRACT_FEATURES.find((item) => item.key === key) ?? EXTRACT_FEATURES[5]
}

/** 解析服务只随本机工具箱启动，本机页面可使用全部平台 */
export function isLocalExtractPage(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname.toLowerCase()
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.localhost')
  )
}

/** 线上版通过 Serverless Worker 提供解析，构建时由 VITE_EXTRACT_SERVICE_URL 注入 */
export const REMOTE_EXTRACT_SERVICE_URL = normalizeRemoteExtractUrl(
  import.meta.env.VITE_EXTRACT_SERVICE_URL,
)

/** 线上 Worker 支持全部平台；通用链接仅限直链媒体 */
export const REMOTE_EXTRACT_PLATFORMS: ExtractPlatform[] = [
  'douyin',
  'kuaishou',
  'bilibili',
  'xiaohongshu',
  'weibo',
  'generic',
]

export function hasRemoteExtractService(): boolean {
  return Boolean(REMOTE_EXTRACT_SERVICE_URL)
}

export function isExtractFeatureAvailable(key: string): boolean {
  if (isLocalExtractPage()) return true
  return hasRemoteExtractService() && REMOTE_EXTRACT_PLATFORMS.includes(key as ExtractPlatform)
}

function normalizeRemoteExtractUrl(value: string | undefined): string {
  const input = String(value || '').trim()
  if (!input) return ''
  try {
    const parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return ''
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return ''
  }
}
