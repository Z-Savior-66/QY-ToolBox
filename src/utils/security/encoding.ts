/** 加密工具共用的字节编码辅助函数 */

/** 字节数组转十六进制字符串 */
export function bytesToHex(bytes: Uint8Array, uppercase = false): string {
  let result = ''
  for (const byte of bytes) result += byte.toString(16).padStart(2, '0')
  return uppercase ? result.toUpperCase() : result
}

/** 解析十六进制输入，支持空格、逗号、0x 与 \x 前缀；无效时返回 null */
export function hexToBytes(input: string): Uint8Array | null {
  const cleaned = input
    .replace(/\\x/gi, '')
    .replace(/0x/gi, '')
    .replace(/[\s,;，；:：-]+/g, '')
  if (!cleaned) return new Uint8Array()
  if (!/^[0-9a-f]+$/i.test(cleaned) || cleaned.length % 2 !== 0) return null
  const bytes = new Uint8Array(cleaned.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(cleaned.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}

/** 字节数组转 Base64，可选 URL 安全字符与省略填充符 */
export function bytesToBase64(
  bytes: Uint8Array,
  options: { urlSafe?: boolean; pad?: boolean } = {},
): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  let result = btoa(binary)
  if (options.urlSafe) result = result.replace(/\+/g, '-').replace(/\//g, '_')
  if (options.pad === false) result = result.replace(/=+$/, '')
  return result
}

/** 解析 Base64 输入，忽略空白并自动兼容 URL 安全字符与缺失填充；无效时返回 null */
export function base64ToBytes(input: string): Uint8Array | null {
  let cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (cleaned.length % 4 === 1) return null
  if (!/^[A-Za-z0-9+/]*$/.test(cleaned)) return null
  cleaned += '='.repeat((4 - (cleaned.length % 4)) % 4)
  try {
    const binary = atob(cleaned)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

/** 将文本编码为 UTF-8 字节 */
export function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

/** 严格按 UTF-8 解码字节，非法序列返回 null */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** 拼接多个字节数组 */
export function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return result
}
