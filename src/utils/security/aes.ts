/** 基于 Web Crypto 的 AES 文本加密与解密 */
import { base64ToBytes, bytesToBase64, concatBytes, decodeUtf8, encodeUtf8 } from './encoding'
import { md5 } from './hash'

export type AesError = 'emptyPassword' | 'invalidFormat' | 'decryptFailed' | 'invalidUtf8'

export interface AesDecryptResult {
  text: string
  error?: AesError
  /** 实际识别的密文格式 */
  format?: 'gcm' | 'openssl'
}

const PAYLOAD_PREFIX = 'QY1:'
const PBKDF2_ITERATIONS = 210_000
const SALT_LENGTH = 16
const IV_LENGTH = 12
const OPENSSL_MAGIC = 'Salted__'

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

async function deriveGcmKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', encodeUtf8(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** 加密文本，输出 `QY1:` 前缀的自描述密文 */
export async function encryptText(plaintext: string, password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH)
  const iv = randomBytes(IV_LENGTH)
  const key = await deriveGcmKey(password, salt)
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encodeUtf8(plaintext)),
  )
  const payload = concatBytes(Uint8Array.of(1), salt, iv, ciphertext)
  return PAYLOAD_PREFIX + bytesToBase64(payload)
}

/** OpenSSL EVP_BytesToKey（MD5）派生 key 与 iv，兼容 crypto-js 的 AES 密文 */
function opensslDerive(password: Uint8Array, salt: Uint8Array, length: number): Uint8Array {
  const chunks: Uint8Array[] = []
  let previous = new Uint8Array()
  let total = 0
  while (total < length) {
    previous = md5(concatBytes(previous, password, salt))
    chunks.push(previous)
    total += previous.length
  }
  return concatBytes(...chunks).slice(0, length)
}

async function decryptGcm(payload: string, password: string): Promise<AesDecryptResult> {
  const bytes = base64ToBytes(payload)
  const minimumLength = 1 + SALT_LENGTH + IV_LENGTH
  if (!bytes || bytes.length < minimumLength || bytes[0] !== 1) {
    return { text: '', error: 'invalidFormat' }
  }
  const salt = bytes.slice(1, 1 + SALT_LENGTH)
  const iv = bytes.slice(1 + SALT_LENGTH, minimumLength)
  const ciphertext = bytes.slice(minimumLength)
  try {
    const key = await deriveGcmKey(password, salt)
    const plaintext = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext),
    )
    const text = decodeUtf8(plaintext)
    return text === null ? { text: '', error: 'invalidUtf8' } : { text, format: 'gcm' }
  } catch {
    return { text: '', error: 'decryptFailed' }
  }
}

async function decryptOpenSsl(payload: string, password: string): Promise<AesDecryptResult> {
  const bytes = base64ToBytes(payload)
  if (!bytes || bytes.length <= SALT_LENGTH) return { text: '', error: 'invalidFormat' }
  const magic = String.fromCharCode(...bytes.slice(0, 8))
  if (magic !== OPENSSL_MAGIC) return { text: '', error: 'invalidFormat' }
  const salt = bytes.slice(8, 16)
  const ciphertext = bytes.slice(16)
  const material = opensslDerive(encodeUtf8(password), salt, 32 + 16)
  try {
    const key = await crypto.subtle.importKey('raw', material.slice(0, 32), 'AES-CBC', false, [
      'decrypt',
    ])
    const plaintext = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-CBC', iv: material.slice(32) }, key, ciphertext),
    )
    const text = decodeUtf8(plaintext)
    return text === null ? { text: '', error: 'invalidUtf8' } : { text, format: 'openssl' }
  } catch {
    return { text: '', error: 'decryptFailed' }
  }
}

/** 解密文本，自动识别本工具格式与 OpenSSL/crypto-js 的 AES-CBC 格式 */
export async function decryptText(payload: string, password: string): Promise<AesDecryptResult> {
  if (!password) return { text: '', error: 'emptyPassword' }
  const trimmed = payload.trim()
  if (!trimmed) return { text: '', error: 'invalidFormat' }
  if (trimmed.startsWith(PAYLOAD_PREFIX)) {
    return decryptGcm(trimmed.slice(PAYLOAD_PREFIX.length), password)
  }
  return decryptOpenSsl(trimmed, password)
}
