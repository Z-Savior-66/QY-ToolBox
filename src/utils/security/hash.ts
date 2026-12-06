/** MD5、MD2 与 Web Crypto SHA 摘要实现 */
import { bytesToBase64, bytesToHex } from './encoding'

export type DigestEncoding = 'hex' | 'base64'

export type ShaAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512'

/** 计算 SHA 摘要，依赖浏览器 Web Crypto */
export async function shaDigest(algorithm: ShaAlgorithm, data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest(algorithm, data)
  return new Uint8Array(digest)
}

/** 将摘要字节格式化为十六进制或 Base64 */
export function formatDigest(
  bytes: Uint8Array,
  encoding: DigestEncoding,
  uppercase = false,
): string {
  if (encoding === 'base64') return bytesToBase64(bytes)
  return bytesToHex(bytes, uppercase)
}

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]

const MD5_CONSTANTS = Array.from(
  { length: 64 },
  (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0,
)

/** RFC 1321 MD5，返回 16 字节摘要 */
export function md5(bytes: Uint8Array): Uint8Array {
  const bitLength = BigInt(bytes.length) * 8n
  const paddedLength = (((bytes.length + 8) >>> 6) + 1) << 6
  const buffer = new Uint8Array(paddedLength)
  buffer.set(bytes)
  buffer[bytes.length] = 0x80
  const view = new DataView(buffer.buffer)
  view.setUint32(paddedLength - 8, Number(bitLength & 0xffffffffn), true)
  view.setUint32(paddedLength - 4, Number((bitLength >> 32n) & 0xffffffffn), true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const words = new Uint32Array(16)

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4, true)
    }
    let a = a0
    let b = b0
    let c = c0
    let d = d0
    for (let index = 0; index < 64; index += 1) {
      let mixed: number
      let wordIndex: number
      if (index < 16) {
        mixed = (b & c) | (~b & d)
        wordIndex = index
      } else if (index < 32) {
        mixed = (d & b) | (~d & c)
        wordIndex = (5 * index + 1) % 16
      } else if (index < 48) {
        mixed = b ^ c ^ d
        wordIndex = (3 * index + 5) % 16
      } else {
        mixed = c ^ (b | ~d)
        wordIndex = (7 * index) % 16
      }
      const shift = MD5_SHIFTS[index]
      const sum = (a + mixed + MD5_CONSTANTS[index] + words[wordIndex]) >>> 0
      const rotated = ((sum << shift) | (sum >>> (32 - shift))) >>> 0
      const next = (b + rotated) >>> 0
      a = d
      d = c
      c = b
      b = next
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }

  const result = new Uint8Array(16)
  const output = new DataView(result.buffer)
  output.setUint32(0, a0, true)
  output.setUint32(4, b0, true)
  output.setUint32(8, c0, true)
  output.setUint32(12, d0, true)
  return result
}

const MD2_S_BOX = [
  0x29, 0x2e, 0x43, 0xc9, 0xa2, 0xd8, 0x7c, 0x01, 0x3d, 0x36, 0x54, 0xa1, 0xec, 0xf0, 0x06, 0x13,
  0x62, 0xa7, 0x05, 0xf3, 0xc0, 0xc7, 0x73, 0x8c, 0x98, 0x93, 0x2b, 0xd9, 0xbc, 0x4c, 0x82, 0xca,
  0x1e, 0x9b, 0x57, 0x3c, 0xfd, 0xd4, 0xe0, 0x16, 0x67, 0x42, 0x6f, 0x18, 0x8a, 0x17, 0xe5, 0x12,
  0xbe, 0x4e, 0xc4, 0xd6, 0xda, 0x9e, 0xde, 0x49, 0xa0, 0xfb, 0xf5, 0x8e, 0xbb, 0x2f, 0xee, 0x7a,
  0xa9, 0x68, 0x79, 0x91, 0x15, 0xb2, 0x07, 0x3f, 0x94, 0xc2, 0x10, 0x89, 0x0b, 0x22, 0x5f, 0x21,
  0x80, 0x7f, 0x5d, 0x9a, 0x5a, 0x90, 0x32, 0x27, 0x35, 0x3e, 0xcc, 0xe7, 0xbf, 0xf7, 0x97, 0x03,
  0xff, 0x19, 0x30, 0xb3, 0x48, 0xa5, 0xb5, 0xd1, 0xd7, 0x5e, 0x92, 0x2a, 0xac, 0x56, 0xaa, 0xc6,
  0x4f, 0xb8, 0x38, 0xd2, 0x96, 0xa4, 0x7d, 0xb6, 0x76, 0xfc, 0x6b, 0xe2, 0x9c, 0x74, 0x04, 0xf1,
  0x45, 0x9d, 0x70, 0x59, 0x64, 0x71, 0x87, 0x20, 0x86, 0x5b, 0xcf, 0x65, 0xe6, 0x2d, 0xa8, 0x02,
  0x1b, 0x60, 0x25, 0xad, 0xae, 0xb0, 0xb9, 0xf6, 0x1c, 0x46, 0x61, 0x69, 0x34, 0x40, 0x7e, 0x0f,
  0x55, 0x47, 0xa3, 0x23, 0xdd, 0x51, 0xaf, 0x3a, 0xc3, 0x5c, 0xf9, 0xce, 0xba, 0xc5, 0xea, 0x26,
  0x2c, 0x53, 0x0d, 0x6e, 0x85, 0x28, 0x84, 0x09, 0xd3, 0xdf, 0xcd, 0xf4, 0x41, 0x81, 0x4d, 0x52,
  0x6a, 0xdc, 0x37, 0xc8, 0x6c, 0xc1, 0xab, 0xfa, 0x24, 0xe1, 0x7b, 0x08, 0x0c, 0xbd, 0xb1, 0x4a,
  0x78, 0x88, 0x95, 0x8b, 0xe3, 0x63, 0xe8, 0x6d, 0xe9, 0xcb, 0xd5, 0xfe, 0x3b, 0x00, 0x1d, 0x39,
  0xf2, 0xef, 0xb7, 0x0e, 0x66, 0x58, 0xd0, 0xe4, 0xa6, 0x77, 0x72, 0xf8, 0xeb, 0x75, 0x4b, 0x0a,
  0x31, 0x44, 0x50, 0xb4, 0x8f, 0xed, 0x1f, 0x1a, 0xdb, 0x99, 0x8d, 0x33, 0x9f, 0x11, 0x83, 0x14,
]

/** RFC 1319 MD2，返回 16 字节摘要 */
export function md2(bytes: Uint8Array): Uint8Array {
  const padding = 16 - (bytes.length % 16)
  const padded = new Uint8Array(bytes.length + padding)
  padded.set(bytes)
  padded.fill(padding, bytes.length)

  const state = new Uint8Array(48)
  const checksum = new Uint8Array(16)
  let lastChecksum = 0

  const compress = (block: Uint8Array) => {
    for (let index = 0; index < 16; index += 1) {
      state[16 + index] = block[index]
      state[32 + index] = block[index] ^ state[index]
    }
    let value = 0
    for (let round = 0; round < 18; round += 1) {
      for (let index = 0; index < 48; index += 1) {
        value = state[index] ^ MD2_S_BOX[value]
        state[index] = value
      }
      value = (value + round) & 0xff
    }
  }

  for (let offset = 0; offset < padded.length; offset += 16) {
    const block = padded.subarray(offset, offset + 16)
    for (let index = 0; index < 16; index += 1) {
      checksum[index] ^= MD2_S_BOX[block[index] ^ lastChecksum]
      lastChecksum = checksum[index]
    }
    compress(block)
  }
  compress(checksum)

  return state.slice(0, 16)
}
