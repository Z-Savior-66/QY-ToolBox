import { describe, expect, it } from 'vitest'
import {
  addToDate,
  diffDates,
  formatDateValue,
  formatWeekday,
  parseDateValue,
  todayDateValue,
} from '@/utils/digital/dateCalc'

describe('parseDateValue', () => {
  it('解析合法日期并拒绝非法日期', () => {
    expect(parseDateValue('2024-02-29')).toEqual(new Date(2024, 1, 29))
    expect(parseDateValue(' 2024-01-02 ')).toEqual(new Date(2024, 0, 2))
    expect(parseDateValue('2023-02-29')).toBeNull()
    expect(parseDateValue('2024-13-01')).toBeNull()
    expect(parseDateValue('2024-1-2')).toBeNull()
    expect(parseDateValue('not-a-date')).toBeNull()
  })
})

describe('formatDateValue', () => {
  it('按本地日期补零输出 YYYY-MM-DD', () => {
    expect(formatDateValue(new Date(2024, 0, 2))).toBe('2024-01-02')
    expect(formatDateValue(new Date(2024, 11, 31))).toBe('2024-12-31')
    expect(todayDateValue()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('diffDates', () => {
  it('计算同月、跨月与跨年的日历差', () => {
    expect(diffDates('2024-01-01', '2024-01-31')).toEqual({
      years: 0,
      months: 0,
      days: 30,
      totalDays: 30,
      weeks: 4,
      workdays: 23,
      reversed: false,
    })
    expect(diffDates('2024-01-31', '2024-03-01')).toEqual({
      years: 0,
      months: 1,
      days: 1,
      totalDays: 30,
      weeks: 4,
      workdays: 23,
      reversed: false,
    })
    expect(diffDates('2020-01-15', '2024-03-20')).toEqual({
      years: 4,
      months: 2,
      days: 5,
      totalDays: 1526,
      weeks: 218,
      workdays: 1091,
      reversed: false,
    })
  })

  it('开始日期晚于结束日期时自动交换并标记 reversed', () => {
    expect(diffDates('2024-03-01', '2024-01-31')).toEqual({
      years: 0,
      months: 1,
      days: 1,
      totalDays: 30,
      weeks: 4,
      workdays: 23,
      reversed: true,
    })
  })

  it('相同日期为零差且非法日期返回 null', () => {
    expect(diffDates('2024-05-01', '2024-05-01')).toMatchObject({
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      workdays: 1,
      reversed: false,
    })
    expect(diffDates('2024-02-30', '2024-03-01')).toBeNull()
    expect(diffDates('2024-03-01', '')).toBeNull()
  })
})

describe('addToDate', () => {
  it('按月加减时日期收敛到月末', () => {
    expect(formatDateValue(addToDate('2024-01-31', { days: 0, weeks: 0, months: 1, years: 0 }, 1)!)).toBe(
      '2024-02-29',
    )
    expect(formatDateValue(addToDate('2024-01-31', { days: 0, weeks: 0, months: 1, years: 0 }, -1)!)).toBe(
      '2023-12-31',
    )
  })

  it('同时叠加年、月、周、天', () => {
    const result = addToDate('2024-01-01', { days: 3, weeks: 1, months: 2, years: 1 }, 1)
    expect(formatDateValue(result!)).toBe('2025-03-11')
  })

  it('基准日期非法时返回 null', () => {
    expect(addToDate('2023-02-29', { days: 1, weeks: 0, months: 0, years: 0 }, 1)).toBeNull()
  })
})

describe('formatWeekday', () => {
  it('按语言输出星期名称', () => {
    const date = new Date(2024, 0, 1)
    expect(formatWeekday(date, 'zh')).toBe('星期一')
    expect(formatWeekday(date, 'en')).toBe('Monday')
  })
})
