const FORM_ENDPOINT = 'https://formsubmit.co/ajax'
const MAX_MESSAGE = 1000
const MAX_CONTACT = 200
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

/**
 * 将站内建议转发到站点维护者邮箱。
 * FormSubmit 的 message 字段会错误转码中文，content 字段能正常保留 UTF-8，
 * 因此正文放入 content，message 使用固定文本。
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' })
  }

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      return sendJson(res, 400, { ok: false, error: 'INVALID_BODY' })
    }
  }
  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { ok: false, error: 'INVALID_BODY' })
  }

  // 蜜罐字段被填写时静默丢弃，避免向机器人暴露校验规则
  if (typeof body.website === 'string' && body.website.trim()) {
    return sendJson(res, 200, { ok: true })
  }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const contact = typeof body.contact === 'string' ? body.contact.trim() : ''
  const locale = body.locale === 'en' ? 'en' : 'zh'

  if (!message) return sendJson(res, 400, { ok: false, error: 'EMPTY_MESSAGE' })
  if (message.length > MAX_MESSAGE) {
    return sendJson(res, 400, { ok: false, error: 'MESSAGE_TOO_LONG' })
  }
  if (contact.length > MAX_CONTACT || (contact && !EMAIL_RE.test(contact))) {
    return sendJson(res, 400, { ok: false, error: 'INVALID_EMAIL' })
  }

  const recipient = String(process.env.FEEDBACK_EMAIL || '').trim()
  if (!recipient) {
    console.error('[feedback] FEEDBACK_EMAIL is not configured')
    return sendJson(res, 503, { ok: false, error: 'NOT_CONFIGURED' })
  }

  const payload = {
    _subject: locale === 'en' ? 'Qingyan Toolbox feedback' : '清砚工具箱建议',
    _template: 'table',
    _captcha: 'false',
    name: '清砚工具箱访客',
    message: 'Hallo',
    // FormSubmit 的 message 字段会错误转码中文，content 字段可正常显示
    content: message,
    email: contact || recipient,
    _replyto: contact || recipient,
    _honey: '',
  }

  try {
    // 使用浏览器一致的请求头，避免上游风控拦截
    const upstream = await fetch(`${FORM_ENDPOINT}/${encodeURIComponent(recipient)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Origin: 'https://qy-toolbox.vercel.app',
        Referer: 'https://qy-toolbox.vercel.app/',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    })

    const text = await upstream.text()
    let result = null
    try {
      result = JSON.parse(text)
    } catch {
      // 非 JSON 响应按失败处理
    }

    if (!upstream.ok || !result || String(result.success) === 'false') {
      console.error(
        '[feedback] FormSubmit rejected the request',
        upstream.status,
        text.slice(0, 300),
      )
      return sendJson(res, 502, { ok: false, error: 'SEND_FAILED' })
    }

    return sendJson(res, 200, { ok: true })
  } catch (error) {
    console.error(
      '[feedback] Failed to send feedback',
      error instanceof Error ? error.message : String(error),
    )
    return sendJson(res, 502, { ok: false, error: 'SEND_FAILED' })
  }
}
