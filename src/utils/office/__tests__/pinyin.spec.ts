import { describe, expect, it } from 'vitest'
import { convertToPinyin } from '@/utils/office/pinyin'

describe('convertToPinyin', () => {
  it('空文本直接返回空字符串', async () => {
    expect(await convertToPinyin('', 'tone')).toBe('')
  })

  it('支持带声调、数字、无声调与首字母模式', async () => {
    expect(await convertToPinyin('你好', 'tone')).toBe('nǐ hǎo')
    expect(await convertToPinyin('你好', 'number')).toBe('ni3 hao3')
    expect(await convertToPinyin('你好', 'plain')).toBe('ni hao')
    expect(await convertToPinyin('你好', 'first')).toBe('n h')
  })
})
