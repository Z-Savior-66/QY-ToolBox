import { describe, expect, it } from 'vitest'
import { decryptText, encryptText } from '@/utils/security/aes'
import { base64ToBytes, bytesToBase64, concatBytes, encodeUtf8 } from '@/utils/security/encoding'
import { md5 } from '@/utils/security/hash'

/** 用 EVP_BytesToKey(MD5) + AES-256-CBC 构造 OpenSSL/crypto-js 兼容密文 */
async function buildOpenSslPayload(plaintext: string, password: string): Promise<string> {
  const passwordBytes = encodeUtf8(password)
  const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
  const chunks: Uint8Array[] = []
  let previous = new Uint8Array()
  while (chunks.length < 3) {
    previous = md5(concatBytes(previous, passwordBytes, salt))
    chunks.push(previous)
  }
  const material = concatBytes(...chunks)
  const key = material.slice(0, 32)
  const iv = material.slice(32, 48)
  const cryptoKey = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt'])
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, cryptoKey, encodeUtf8(plaintext)),
  )
  return bytesToBase64(concatBytes(encodeUtf8('Salted__'), salt, ciphertext))
}

describe('encryptText / decryptText', () => {
  it('QY1 格式加解密往返并支持中文与符号', async () => {
    const payload = await encryptText('清砚工具箱 · Hello! 🔐', 's3cret-密码')
    expect(payload.startsWith('QY1:')).toBe(true)
    const decrypted = await decryptText(payload, 's3cret-密码')
    expect(decrypted).toEqual({ text: '清砚工具箱 · Hello! 🔐', format: 'gcm' })
  })

  it('相同明文每次加密得到不同密文', async () => {
    const first = await encryptText('same', 'password')
    const second = await encryptText('same', 'password')
    expect(first).not.toBe(second)
    expect(await decryptText(first, 'password')).toMatchObject({ text: 'same' })
  })

  it('密码错误、空密码与格式错误返回对应错误码', async () => {
    const payload = await encryptText('secret', 'right')
    expect((await decryptText(payload, 'wrong')).error).toBe('decryptFailed')
    expect(await decryptText(payload, '')).toEqual({ text: '', error: 'emptyPassword' })
    expect(await decryptText('   ', 'password')).toEqual({ text: '', error: 'invalidFormat' })
    expect(await decryptText('QY1:', 'password')).toEqual({ text: '', error: 'invalidFormat' })
    expect(await decryptText('QY1:AAAA', 'password')).toEqual({ text: '', error: 'invalidFormat' })

    const wrongVersion = concatBytes(new Uint8Array([2]), new Uint8Array(40))
    expect(await decryptText(`QY1:${bytesToBase64(wrongVersion)}`, 'password')).toEqual({
      text: '',
      error: 'invalidFormat',
    })
  })

  it('自动识别并解密 OpenSSL / crypto-js AES-CBC 密文', async () => {
    const payload = await buildOpenSslPayload('兼容旧格式', 'legacy-pass')
    expect(payload.startsWith('QY1:')).toBe(false)
    expect(await decryptText(payload, 'legacy-pass')).toEqual({
      text: '兼容旧格式',
      format: 'openssl',
    })
    expect((await decryptText(payload, 'wrong-pass')).error).toBe('decryptFailed')
  })

  it('OpenSSL 格式校验失败返回 invalidFormat', async () => {
    expect(await decryptText(bytesToBase64(new Uint8Array(16)), 'password')).toEqual({
      text: '',
      error: 'invalidFormat',
    })
    expect(await decryptText(bytesToBase64(encodeUtf8('NotSalted__12345678')), 'password')).toEqual({
      text: '',
      error: 'invalidFormat',
    })
    expect(base64ToBytes('!!!')).toBeNull()
  })
})
