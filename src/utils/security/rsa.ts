export type RsaPadding = 'oaep' | 'pkcs1'
export type RsaErrorCode = 'key' | 'tooLong' | 'decrypt' | 'format'

export class RsaError extends Error {
  readonly code: RsaErrorCode
  readonly limit?: number

  constructor(code: RsaErrorCode, limit?: number) {
    super(code)
    this.code = code
    this.limit = limit
  }
}

import { loadForge } from '../forge'

function schemeOf(padding: RsaPadding): 'RSA-OAEP' | 'RSAES-PKCS1-V1_5' {
  return padding === 'oaep' ? 'RSA-OAEP' : 'RSAES-PKCS1-V1_5'
}

function optionsOf(
  forge: typeof import('node-forge'),
  padding: RsaPadding,
): { md: import('node-forge').md.MessageDigest } | undefined {
  return padding === 'oaep' ? { md: forge.md.sha256.create() } : undefined
}

/** 生成 PKCS#8 私钥与 SPKI 公钥；密钥生成在主线程完成，位数越大耗时越久 */
export async function generateRsaKeyPair(bits: number): Promise<{
  privateKey: string
  publicKey: string
}> {
  const forge = await loadForge()
  // 先让浏览器完成一帧渲染，否则加载状态会被同步计算阻塞
  await new Promise<void>((resolve) => setTimeout(resolve, 50))
  const keyPair = forge.pki.rsa.generateKeyPair({ bits, e: 0x10001 })
  const privateKey = forge.pki.privateKeyInfoToPem(
    forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(keyPair.privateKey)),
  )
  const publicKey = forge.pki.publicKeyToPem(keyPair.publicKey)
  return { privateKey, publicKey }
}

/** 公钥可加密的最大明文字节数 */
export async function rsaPlaintextLimit(
  publicKeyPem: string,
  padding: RsaPadding,
): Promise<number> {
  const forge = await loadForge()
  try {
    const publicKey = forge.pki.publicKeyFromPem(publicKeyPem)
    const size = Math.ceil(publicKey.n.bitLength() / 8)
    return size - (padding === 'oaep' ? 66 : 11)
  } catch {
    throw new RsaError('key')
  }
}

export async function rsaEncrypt(
  text: string,
  publicKeyPem: string,
  padding: RsaPadding,
): Promise<string> {
  const forge = await loadForge()
  let publicKey: import('node-forge').pki.rsa.PublicKey
  try {
    publicKey = forge.pki.publicKeyFromPem(publicKeyPem)
  } catch {
    throw new RsaError('key')
  }
  const bytes = forge.util.encodeUtf8(text)
  const limit = Math.ceil(publicKey.n.bitLength() / 8) - (padding === 'oaep' ? 66 : 11)
  if (bytes.length > limit) throw new RsaError('tooLong', limit)
  const encrypted = publicKey.encrypt(bytes, schemeOf(padding), optionsOf(forge, padding))
  return forge.util.encode64(encrypted, 64)
}

export async function rsaDecrypt(
  ciphertext: string,
  privateKeyPem: string,
  padding: RsaPadding,
): Promise<string> {
  const clean = ciphertext.replace(/\s+/g, '')
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean) || clean.length % 4 !== 0) {
    throw new RsaError('format')
  }
  const forge = await loadForge()
  let privateKey: import('node-forge').pki.rsa.PrivateKey
  try {
    privateKey = forge.pki.privateKeyFromPem(privateKeyPem)
  } catch {
    throw new RsaError('key')
  }
  try {
    const decrypted = privateKey.decrypt(
      forge.util.decode64(clean),
      schemeOf(padding),
      optionsOf(forge, padding),
    )
    return forge.util.decodeUtf8(decrypted)
  } catch {
    throw new RsaError('decrypt')
  }
}
