import { describe, expect, it } from 'vitest'
import {
  currentTimeZone,
  formatOffset,
  formatZoned,
  getZonedParts,
  listTimeZones,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
  zoneOffsetMinutes,
  zonedTimeToDate,
} from '@/utils/digital/timezone'

describe('getZonedParts', () => {
  it('读取指定时区的日历时间分量', () => {
    const date = new Date('2024-01-01T00:00:00Z')
    expect(getZonedParts(date, 'UTC')).toEqual({
      year: 2024,
      month: 1,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
    })
    expect(getZonedParts(date, 'Asia/Shanghai')).toEqual({
      year: 2024,
      month: 1,
      day: 1,
      hour: 8,
      minute: 0,
      second: 0,
    })
    expect(getZonedParts(date, 'America/New_York')).toEqual({
      year: 2023,
      month: 12,
      day: 31,
      hour: 19,
      minute: 0,
      second: 0,
    })
  })
})

describe('zonedTimeToDate', () => {
  it('把时区墙上时间转换为绝对时间并处理夏令时', () => {
    const shanghai = zonedTimeToDate(
      { year: 2024, month: 1, day: 1, hour: 8, minute: 0, second: 0 },
      'Asia/Shanghai',
    )
    expect(shanghai?.toISOString()).toBe('2024-01-01T00:00:00.000Z')

    const summer = zonedTimeToDate(
      { year: 2024, month: 7, day: 1, hour: 12, minute: 0, second: 0 },
      'America/New_York',
    )
    expect(summer?.toISOString()).toBe('2024-07-01T16:00:00.000Z')

    const winter = zonedTimeToDate(
      { year: 2024, month: 1, day: 1, hour: 12, minute: 0, second: 0 },
      'America/New_York',
    )
    expect(winter?.toISOString()).toBe('2024-01-01T17:00:00.000Z')
  })

  it('不存在的夏令时跳变本地时间返回 null', () => {
    const gap = zonedTimeToDate(
      { year: 2024, month: 3, day: 10, hour: 2, minute: 30, second: 0 },
      'America/New_York',
    )
    expect(gap).toBeNull()
  })
})

describe('时区偏移与格式化', () => {
  it('zoneOffsetMinutes 计算时区偏移分钟数', () => {
    const winter = new Date('2024-01-01T00:00:00Z')
    const summer = new Date('2024-07-01T00:00:00Z')
    expect(zoneOffsetMinutes(winter, 'Asia/Shanghai')).toBe(480)
    expect(zoneOffsetMinutes(winter, 'UTC')).toBe(0)
    expect(zoneOffsetMinutes(winter, 'America/New_York')).toBe(-300)
    expect(zoneOffsetMinutes(summer, 'America/New_York')).toBe(-240)
  })

  it('formatOffset 格式化偏移字符串', () => {
    expect(formatOffset(480)).toBe('UTC+08:00')
    expect(formatOffset(0)).toBe('UTC+00:00')
    expect(formatOffset(-330)).toBe('UTC-05:30')
    expect(formatOffset(-45)).toBe('UTC-00:45')
  })

  it('formatZoned 输出指定时区时间并可附带偏移', () => {
    const date = new Date('2024-01-01T00:00:00Z')
    const zh = formatZoned(date, 'Asia/Shanghai', 'zh')
    expect(zh).toContain('2024')
    expect(zh).toContain('08:00:00')
    const en = formatZoned(date, 'Asia/Shanghai', 'en', { withOffset: true })
    expect(en).toContain('08:00:00')
    expect(en.endsWith('(UTC+08:00)')).toBe(true)
  })
})

describe('datetime-local 值转换', () => {
  it('格式化为补零字符串', () => {
    expect(
      toDateTimeLocalValue({ year: 2024, month: 1, day: 2, hour: 3, minute: 4, second: 5 }),
    ).toBe('2024-01-02T03:04:05')
  })

  it('解析为时间分量并补全省略的秒', () => {
    expect(parseDateTimeLocalValue('2024-01-02T03:04:05')).toEqual({
      year: 2024,
      month: 1,
      day: 2,
      hour: 3,
      minute: 4,
      second: 5,
    })
    expect(parseDateTimeLocalValue('2024-01-02T03:04')).toEqual({
      year: 2024,
      month: 1,
      day: 2,
      hour: 3,
      minute: 4,
      second: 0,
    })
    expect(parseDateTimeLocalValue('2024-01-02')).toBeNull()
  })
})

describe('时区列表', () => {
  it('当前时区与 UTC 排在最前且无重复', () => {
    const zones = listTimeZones()
    expect(zones[0]).toBe(currentTimeZone())
    expect(zones).toContain('UTC')
    expect(zones).toContain('Asia/Shanghai')
    expect(new Set(zones).size).toBe(zones.length)
    if (currentTimeZone() !== 'UTC') expect(zones[1]).toBe('UTC')
  })
})
