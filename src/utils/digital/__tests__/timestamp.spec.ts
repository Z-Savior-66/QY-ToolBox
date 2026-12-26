import { describe, expect, it } from 'vitest'
import {
  formatLocal,
  formatRelative,
  formatTimezoneOffset,
  formatUtc,
  formatWeekday,
  parseTimestampInput,
} from '@/utils/digital/timestamp'

describe('parseTimestampInput', () => {
  it('自动区分秒级与毫秒级时间戳', () => {
    const seconds = parseTimestampInput('1700000000', 'auto')
    expect(seconds?.seconds).toBe(1700000000)
    expect(seconds?.milliseconds).toBe(1700000000000)
    expect(seconds?.date.getTime()).toBe(1700000000000)

    const milliseconds = parseTimestampInput('1700000000000', 'auto')
    expect(milliseconds?.seconds).toBe(1700000000)
    expect(milliseconds?.milliseconds).toBe(1700000000000)

    expect(parseTimestampInput('1700000000000', 'seconds')?.milliseconds).toBe(1700000000000000)
    expect(parseTimestampInput('1700000000', 'milliseconds')?.milliseconds).toBe(1700000000)
  })

  it('解析本地日期时间字符串', () => {
    expect(parseTimestampInput('2024-01-02 03:04:05', 'auto')?.date.getTime()).toBe(
      new Date(2024, 0, 2, 3, 4, 5).getTime(),
    )
    expect(parseTimestampInput('2024-01-02T03:04', 'auto')?.date.getTime()).toBe(
      new Date(2024, 0, 2, 3, 4, 0).getTime(),
    )
    expect(parseTimestampInput('2024-1-2', 'auto')?.date.getTime()).toBe(
      new Date(2024, 0, 2).getTime(),
    )
  })

  it('支持 ISO 字符串与负数时间戳', () => {
    expect(parseTimestampInput('2024-01-02T03:04:05Z', 'auto')?.milliseconds).toBe(
      Date.UTC(2024, 0, 2, 3, 4, 5),
    )
    expect(parseTimestampInput('-1', 'seconds')?.milliseconds).toBe(-1000)
    expect(parseTimestampInput('-1', 'seconds')?.seconds).toBe(-1)
  })

  it('空值与非法输入返回 null', () => {
    expect(parseTimestampInput('', 'auto')).toBeNull()
    expect(parseTimestampInput('   ', 'auto')).toBeNull()
    expect(parseTimestampInput('not a date', 'auto')).toBeNull()
    expect(parseTimestampInput('1e999999', 'auto')).toBeNull()
  })
})

describe('日期格式化', () => {
  it('formatLocal 按本地时间格式化', () => {
    expect(formatLocal(new Date(2024, 0, 2, 3, 4, 5))).toBe('2024-01-02 03:04:05')
  })

  it('formatUtc 按 UTC 时间格式化', () => {
    expect(formatUtc(new Date(Date.UTC(2024, 0, 2, 3, 4, 5)))).toBe('2024-01-02 03:04:05')
  })

  it('formatWeekday 按语言输出星期', () => {
    const date = new Date(2024, 0, 1)
    expect(formatWeekday(date, 'zh')).toBe('星期一')
    expect(formatWeekday(date, 'en')).toBe('Monday')
  })

  it('formatRelative 输出相对时间描述', () => {
    const now = Date.UTC(2024, 0, 10, 12, 0, 0)
    expect(formatRelative(new Date(now - 3 * 86_400_000), now, 'en')).toBe('3 days ago')
    expect(formatRelative(new Date(now + 2 * 3_600_000), now, 'en')).toBe('in 2 hours')
    expect(formatRelative(new Date(now - 3 * 86_400_000), now, 'zh')).toBe('3天前')
  })

  it('formatTimezoneOffset 格式化时区偏移', () => {
    expect(formatTimezoneOffset({ getTimezoneOffset: () => -480 } as Date)).toBe('UTC+08:00')
    expect(formatTimezoneOffset({ getTimezoneOffset: () => 0 } as Date)).toBe('UTC+00:00')
    expect(formatTimezoneOffset({ getTimezoneOffset: () => 330 } as Date)).toBe('UTC-05:30')
  })
})
