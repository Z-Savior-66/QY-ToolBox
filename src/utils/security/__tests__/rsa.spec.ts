import { beforeAll, describe, expect, it } from 'vitest'
import {
  RsaError,
  generateRsaKeyPair,
  rsaDecrypt,
  rsaEncrypt,
  rsaPlaintextLimit,
} from '@/utils/security/rsa'

async function captureError(task: Promise<unknown>): Promise<RsaError> {
  try {
    await task
  } catch (error) {
    if (error instanceof RsaError) return error
    throw error
  }
  throw new Error('预期抛出 RsaError')
}

let privateKey = ''
let publicKey = ''

beforeAll(async () => {
  const pair = await generateRsaKeyPair(1024)
  privateKey = pair.privateKey
  publicKey = pair.publicKey
})

describe('generateRsaKeyPair', () => {
  it('生成 PKCS#8 私钥与 SPKI 公钥 PEM', () => {
    expect(privateKey).toContain('-----BEGIN PRIVATE KEY-----')
    expect(publicKey).toContain('-----BEGIN PUBLIC KEY-----')
  })
})

describe('rsaPlaintextLimit', () => {
  it('按填充方式计算最大明文长度', async () => {
    expect(await rsaPlaintextLimit(publicKey, 'oaep')).toBe(62)
    expect(await rsaPlaintextLimit(publicKey, 'pkcs1')).toBe(117)
  })

  it('密钥无效时返回 key 错误', async () => {
    expect((await captureError(rsaPlaintextLimit('not a key', 'oaep'))).code).toBe('key')
  })
})

describe('rsaEncrypt / rsaDecrypt', () => {
  it('完成 OAEP 与 PKCS#1 加解密往返', async () => {
    const oaepCipher = await rsaEncrypt('hello rsa', publicKey, 'oaep')
    expect(oaepCipher).not.toBe('hello rsa')
    expect(await rsaDecrypt(oaepCipher, privateKey, 'oaep')).toBe('hello rsa')

    const pkcs1Cipher = await rsaEncrypt('中文消息', publicKey, 'pkcs1')
    expect(await rsaDecrypt(pkcs1Cipher, privateKey, 'pkcs1')).toBe('中文消息')
    expect((await captureError(rsaDecrypt(pkcs1Cipher, privateKey, 'oaep'))).code).toBe('decrypt')
  })

  it('明文过长时抛出带长度上限的 tooLong', async () => {
    const error = await captureError(rsaEncrypt('a'.repeat(63), publicKey, 'oaep'))
    expect(error.code).toBe('tooLong')
    expect(error.limit).toBe(62)
  })

  it('密钥无效时返回 key 错误', async () => {
    expect((await captureError(rsaEncrypt('x', 'not a key', 'oaep'))).code).toBe('key')
    expect((await captureError(rsaDecrypt('AAAA', 'not a key', 'oaep'))).code).toBe('key')
  })

  it('密文不是合法 Base64 时返回 format 错误', async () => {
    expect((await captureError(rsaDecrypt('', privateKey, 'oaep'))).code).toBe('format')
    expect((await captureError(rsaDecrypt('not base64!', privateKey, 'oaep'))).code).toBe('format')
    expect((await captureError(rsaDecrypt('abc', privateKey, 'oaep'))).code).toBe('format')
  })
})
