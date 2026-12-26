import { describe, expect, it } from 'vitest'
import { bytesToHex } from '@/utils/security/encoding'
import { formatDigest, md2, md5, shaDigest } from '@/utils/security/hash'

const encode = (text: string) => new TextEncoder().encode(text)

describe('md5', () => {
  it('计算标准测试向量', () => {
    expect(bytesToHex(md5(encode('')))).toBe('d41d8cd98f00b204e9800998ecf8427e')
    expect(bytesToHex(md5(encode('abc')))).toBe('900150983cd24fb0d6963f7d28e17f72')
    expect(bytesToHex(md5(encode('The quick brown fox jumps over the lazy dog')))).toBe(
      '9e107d9d372bb6826bd81d3542a419d6',
    )
    expect(bytesToHex(md5(encode('清砚')))).toBe('68b0b33ed3c370b75d1509978cf8acea')
  })

  it('处理跨块输入', () => {
    expect(bytesToHex(md5(encode('a'.repeat(100))))).toBe('36a92cc94a9e0fa21f625f8bfb007adf')
    expect(md5(encode('abc'))).toHaveLength(16)
  })
})

describe('md2', () => {
  it('计算标准测试向量', () => {
    expect(bytesToHex(md2(encode('')))).toBe('8350e5a3e24c153df2275c9f80692773')
    expect(bytesToHex(md2(encode('abc')))).toBe('da853b0d3f88d99b30283a69e6ded6bb')
    expect(bytesToHex(md2(encode('message digest')))).toBe('ab4f496bfb2a530b219ff33031fe06b0')
    expect(md2(encode('abc'))).toHaveLength(16)
  })
})

describe('shaDigest 与 formatDigest', () => {
  it('通过 Web Crypto 计算 SHA 摘要', async () => {
    expect(bytesToHex(await shaDigest('SHA-256', encode('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(bytesToHex(await shaDigest('SHA-1', encode('abc')))).toBe(
      'a9993e364706816aba3e25717850c26c9cd0d89d',
    )
    expect(bytesToHex(await shaDigest('SHA-512', encode('abc')))).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a' +
        '2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    )
  })

  it('按十六进制或 Base64 格式化摘要', () => {
    const digest = new Uint8Array([0, 15, 255])
    expect(formatDigest(digest, 'hex')).toBe('000fff')
    expect(formatDigest(digest, 'hex', true)).toBe('000FFF')
    expect(formatDigest(digest, 'base64')).toBe('AA//')
  })
})
