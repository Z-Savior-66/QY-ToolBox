import { REMOTE_EXTRACT_SERVICE_URL } from './extractFeatures'

/** 反馈与视频解析共用同一个 Worker；未配置服务地址时前端回退到 GitHub Issue */
export const FEEDBACK_ENDPOINT = REMOTE_EXTRACT_SERVICE_URL
  ? `${REMOTE_EXTRACT_SERVICE_URL}/feedback`
  : ''

export function hasFeedbackService(): boolean {
  return Boolean(FEEDBACK_ENDPOINT)
}

export async function sendFeedback(
  message: string,
  locale: string,
  honeypot = '',
): Promise<void> {
  if (!FEEDBACK_ENDPOINT) throw new Error('反馈服务未配置')
  const response = await fetch(FEEDBACK_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      locale,
      page: window.location.href,
      website: honeypot,
    }),
  })
  if (!response.ok) {
    throw new Error(`反馈发送失败：${response.status}`)
  }
}
