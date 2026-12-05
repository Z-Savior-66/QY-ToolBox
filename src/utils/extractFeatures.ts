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

/** 视频提取侧边栏项，顺序与占位分组保持一致 */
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

/** 解析服务只随本机工具箱启动，公网部署版本暂不开放视频提取 */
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
