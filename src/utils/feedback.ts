import { REMOTE_EXTRACT_SERVICE_URL } from './extractFeatures'

/** 反馈与视频解析共用同一个 Worker；未配置服务地址时前端回退到 GitHub Issue */
export const FEEDBACK_ENDPOINT = REMOTE_EXTRACT_SERVICE_URL
  ? `${REMOTE_EXTRACT_SERVICE_URL}/feedback`
  : ''

export function hasFeedbackService(): boolean {
  return Boolean(FEEDBACK_ENDPOINT)
}

export interface FeedbackInput {
  message: string
  locale: string
  /** 选填的联系邮箱，便于回复 */
  contact?: string
  /** 蜜罐字段，正常用户留空 */
  honeypot?: string
}

export async function sendFeedback(input: FeedbackInput): Promise<void> {
  if (!FEEDBACK_ENDPOINT) throw new Error('反馈服务未配置')
  const response = await fetch(FEEDBACK_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: input.message,
      locale: input.locale,
      contact: input.contact?.trim() || undefined,
      page: window.location.href,
      website: input.honeypot || '',
    }),
  })
  if (!response.ok) {
    throw new Error(`反馈发送失败：${response.status}`)
  }
}
