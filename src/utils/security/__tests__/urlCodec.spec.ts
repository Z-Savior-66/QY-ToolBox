import { describe, expect, it } from 'vitest'
import { decodeUrl, encodeUrl } from '@/utils/security/urlCodec'

describe('encodeUrl', () => {
  it('component 模式编码结构字符，uri 模式保留结构字符', () => {
    expect(encodeUrl('a b&c=d', 'component')).toEqual({ value: 'a%20b%26c%3Dd' })
    expect(encodeUrl('a b&c=d', 'uri')).toEqual({ value: 'a%20b&c=d' })
    expect(encodeUrl('https://example.com/路径?q=清砚', 'uri')).toEqual({
      value: 'https://example.com/%E8%B7%AF%E5%BE%84?q=%E6%B8%85%E7%A0%9A',
    })
  })

  it('遇到非法代理对返回 invalid', () => {
    expect(encodeUrl('\ud800', 'component')).toEqual({ value: '', error: 'invalid' })
  })
})

describe('decodeUrl', () => {
  it('解码百分号编码文本', () => {
    expect(decodeUrl('%E6%B8%85%E7%A0%9A', false)).toEqual({ value: '清砚' })
    expect(decodeUrl('hello%20world', false)).toEqual({ value: 'hello world' })
  })

  it('可选地把加号视为空格', () => {
    expect(decodeUrl('a+b%20c', true)).toEqual({ value: 'a b c' })
    expect(decodeUrl('a+b%20c', false)).toEqual({ value: 'a+b c' })
  })

  it('非法编码返回 invalid', () => {
    expect(decodeUrl('%E4%B8', false)).toEqual({ value: '', error: 'invalid' })
    expect(decodeUrl('%', false)).toEqual({ value: '', error: 'invalid' })
  })
})
