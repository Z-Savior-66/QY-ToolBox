import { describe, expect, it } from 'vitest'
import { convertChinese } from '@/utils/office/zhConvert'

describe('convertChinese', () => {
  it('空文本直接返回空字符串', async () => {
    expect(await convertChinese('', 's2t')).toBe('')
  })

  it('支持常见繁简转换方向', async () => {
    expect(await convertChinese('汉语', 's2t')).toBe('漢語')
    expect(await convertChinese('漢語', 't2s')).toBe('汉语')
    expect(await convertChinese('鼠标', 's2twp')).toBe('滑鼠')
    expect(await convertChinese('软件', 's2hk')).toBe('軟件')
  })

  it('重复调用复用转换器并保持结果一致', async () => {
    expect(await convertChinese('清砚工具箱', 's2t')).toBe('清硯工具箱')
    expect(await convertChinese('清砚工具箱', 's2t')).toBe('清硯工具箱')
  })
})
