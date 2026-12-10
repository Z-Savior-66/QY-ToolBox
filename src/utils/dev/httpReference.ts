export interface HttpStatus {
  code: number
  name: string
  zh: string
  en: string
}

/** 常用 HTTP 状态码（参考 RFC 9110 与 IANA 注册表） */
export const HTTP_STATUSES: HttpStatus[] = [
  { code: 100, name: 'Continue', zh: '继续发送请求体', en: 'Continue sending the request body' },
  { code: 101, name: 'Switching Protocols', zh: '切换协议', en: 'Switching protocols' },
  { code: 102, name: 'Processing', zh: '正在处理', en: 'Processing' },
  { code: 103, name: 'Early Hints', zh: '早期提示，可预加载资源', en: 'Early hints; resources may be preloaded' },
  { code: 200, name: 'OK', zh: '请求成功', en: 'Request succeeded' },
  { code: 201, name: 'Created', zh: '资源已创建', en: 'Resource created' },
  { code: 202, name: 'Accepted', zh: '请求已接受，尚未处理完成', en: 'Request accepted but not yet completed' },
  { code: 203, name: 'Non-Authoritative Information', zh: '返回的信息来自第三方副本', en: 'Returned metadata came from a third-party copy' },
  { code: 204, name: 'No Content', zh: '成功，无响应体', en: 'Success with no response body' },
  { code: 205, name: 'Reset Content', zh: '重置文档视图', en: 'Reset the document view' },
  { code: 206, name: 'Partial Content', zh: '部分内容（范围请求）', en: 'Partial content from a range request' },
  { code: 207, name: 'Multi-Status', zh: '多状态（WebDAV）', en: 'Multiple statuses (WebDAV)' },
  { code: 208, name: 'Already Reported', zh: '成员已报告（WebDAV）', en: 'Members already reported (WebDAV)' },
  { code: 226, name: 'IM Used', zh: '实例操作已应用', en: 'Instance manipulations applied' },
  { code: 300, name: 'Multiple Choices', zh: '多种重定向选择', en: 'Multiple redirection choices' },
  { code: 301, name: 'Moved Permanently', zh: '资源已永久移动', en: 'Resource moved permanently' },
  { code: 302, name: 'Found', zh: '资源临时位于其他地址', en: 'Resource temporarily at another URL' },
  { code: 303, name: 'See Other', zh: '使用 GET 访问其他地址', en: 'Fetch another URL with GET' },
  { code: 304, name: 'Not Modified', zh: '资源未修改，可使用缓存', en: 'Resource unchanged; use the cache' },
  { code: 307, name: 'Temporary Redirect', zh: '临时重定向，保持请求方法', en: 'Temporary redirect preserving the method' },
  { code: 308, name: 'Permanent Redirect', zh: '永久重定向，保持请求方法', en: 'Permanent redirect preserving the method' },
  { code: 400, name: 'Bad Request', zh: '请求格式有误', en: 'Malformed request' },
  { code: 401, name: 'Unauthorized', zh: '缺少有效身份凭证', en: 'Missing valid authentication credentials' },
  { code: 402, name: 'Payment Required', zh: '需要付费', en: 'Payment required' },
  { code: 403, name: 'Forbidden', zh: '服务器拒绝执行请求', en: 'Server refuses to authorize the request' },
  { code: 404, name: 'Not Found', zh: '资源不存在', en: 'Resource not found' },
  { code: 405, name: 'Method Not Allowed', zh: '请求方法不被允许', en: 'Request method not allowed' },
  { code: 406, name: 'Not Acceptable', zh: '无法满足 Accept 要求', en: 'Cannot satisfy the Accept header' },
  { code: 407, name: 'Proxy Authentication Required', zh: '需要代理身份验证', en: 'Proxy authentication required' },
  { code: 408, name: 'Request Timeout', zh: '请求超时', en: 'Request timed out' },
  { code: 409, name: 'Conflict', zh: '请求与资源当前状态冲突', en: 'Request conflicts with the resource state' },
  { code: 410, name: 'Gone', zh: '资源已被永久删除', en: 'Resource permanently removed' },
  { code: 411, name: 'Length Required', zh: '缺少 Content-Length', en: 'Content-Length is required' },
  { code: 412, name: 'Precondition Failed', zh: '前置条件不满足', en: 'A precondition failed' },
  { code: 413, name: 'Content Too Large', zh: '请求体过大', en: 'Request body too large' },
  { code: 414, name: 'URI Too Long', zh: '请求地址过长', en: 'Request URI too long' },
  { code: 415, name: 'Unsupported Media Type', zh: '不支持的媒体类型', en: 'Unsupported media type' },
  { code: 416, name: 'Range Not Satisfiable', zh: '请求范围无法满足', en: 'Requested range not satisfiable' },
  { code: 417, name: 'Expectation Failed', zh: 'Expect 头无法满足', en: 'Expect header cannot be met' },
  { code: 418, name: "I'm a Teapot", zh: '我是茶壶（愚人节状态码）', en: "I'm a teapot (April Fools' status)" },
  { code: 421, name: 'Misdirected Request', zh: '请求被发送到了无法响应的服务器', en: 'Request sent to a server that cannot respond' },
  { code: 422, name: 'Unprocessable Content', zh: '请求语义有误，无法处理', en: 'Request is well-formed but semantically invalid' },
  { code: 423, name: 'Locked', zh: '资源已锁定（WebDAV）', en: 'Resource locked (WebDAV)' },
  { code: 424, name: 'Failed Dependency', zh: '依赖的请求失败（WebDAV）', en: 'A dependent request failed (WebDAV)' },
  { code: 425, name: 'Too Early', zh: '请求过早，可能被重放', en: 'Request too early; possible replay' },
  { code: 426, name: 'Upgrade Required', zh: '需要升级协议', en: 'Protocol upgrade required' },
  { code: 428, name: 'Precondition Required', zh: '要求携带前置条件', en: 'Request must be conditional' },
  { code: 429, name: 'Too Many Requests', zh: '请求过于频繁，已被限流', en: 'Too many requests; rate limited' },
  { code: 431, name: 'Request Header Fields Too Large', zh: '请求头字段过大', en: 'Request header fields too large' },
  { code: 451, name: 'Unavailable For Legal Reasons', zh: '因法律原因不可用', en: 'Unavailable for legal reasons' },
  { code: 500, name: 'Internal Server Error', zh: '服务器内部错误', en: 'Internal server error' },
  { code: 501, name: 'Not Implemented', zh: '服务器不支持该功能', en: 'Functionality not implemented' },
  { code: 502, name: 'Bad Gateway', zh: '网关收到无效响应', en: 'Gateway received an invalid response' },
  { code: 503, name: 'Service Unavailable', zh: '服务暂不可用', en: 'Service temporarily unavailable' },
  { code: 504, name: 'Gateway Timeout', zh: '网关等待上游超时', en: 'Gateway timed out waiting upstream' },
  { code: 505, name: 'HTTP Version Not Supported', zh: '不支持该 HTTP 版本', en: 'HTTP version not supported' },
  { code: 506, name: 'Variant Also Negotiates', zh: '内容协商配置错误', en: 'Content negotiation misconfiguration' },
  { code: 507, name: 'Insufficient Storage', zh: '存储空间不足（WebDAV）', en: 'Insufficient storage (WebDAV)' },
  { code: 508, name: 'Loop Detected', zh: '检测到循环（WebDAV）', en: 'Loop detected (WebDAV)' },
  { code: 510, name: 'Not Extended', zh: '需要扩展请求', en: 'Further extensions are required' },
  { code: 511, name: 'Network Authentication Required', zh: '需要网络身份验证', en: 'Network authentication required' },
]

export interface HttpMethod {
  name: string
  zh: string
  en: string
  safe: boolean
  idempotent: boolean
}

export const HTTP_METHODS: HttpMethod[] = [
  { name: 'GET', zh: '获取资源，不应产生副作用', en: 'Retrieve a resource without side effects', safe: true, idempotent: true },
  { name: 'HEAD', zh: '与 GET 相同，仅返回响应头', en: 'Same as GET but returns only headers', safe: true, idempotent: true },
  { name: 'OPTIONS', zh: '查询资源支持的通信选项', en: 'Describe the communication options for a resource', safe: true, idempotent: true },
  { name: 'TRACE', zh: '回显服务器收到的请求，用于诊断', en: 'Echo the request for diagnostics', safe: true, idempotent: true },
  { name: 'POST', zh: '提交数据，通常用于创建资源', en: 'Submit data, usually to create a resource', safe: false, idempotent: false },
  { name: 'PUT', zh: '用请求体替换目标资源', en: 'Replace the target resource with the request body', safe: false, idempotent: true },
  { name: 'PATCH', zh: '对资源做局部修改', en: 'Apply partial modifications to a resource', safe: false, idempotent: false },
  { name: 'DELETE', zh: '删除目标资源', en: 'Delete the target resource', safe: false, idempotent: true },
  { name: 'CONNECT', zh: '与目标建立隧道连接', en: 'Establish a tunnel to the target', safe: false, idempotent: false },
]

export interface MimeType {
  type: string
  extensions: string[]
}

let mimeCache: MimeType[] | null = null

/** 按需加载 mime-db，约千条记录；仅保留有扩展名的类型 */
export async function loadMimeTypes(): Promise<MimeType[]> {
  if (mimeCache) return mimeCache
  const module = await import('mime-db')
  const db = ((module as { default?: unknown }).default ?? module) as Record<
    string,
    { extensions?: string[] }
  >
  mimeCache = Object.entries(db)
    .filter(([, meta]) => meta.extensions?.length)
    .map(([type, meta]) => ({ type, extensions: [...(meta.extensions ?? [])] }))
    .sort((left, right) => left.type.localeCompare(right.type))
  return mimeCache
}
