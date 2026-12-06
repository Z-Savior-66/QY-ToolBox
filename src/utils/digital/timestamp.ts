/** 时间戳与日期字符串的解析、格式化 */

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds'

export interface ParsedTimestamp {
  date: Date
  seconds: number
  milliseconds: number
}

/** 本地日期格式：YYYY-MM-DD 或 YYYY-MM-DD HH:mm(:ss)，按本地时区解释 */
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/

const pad = (value: number) => String(value).padStart(2, '0')

function isNumeric(text: string): boolean {
  return /^[-+]?\d+(?:\.\d+)?$/.test(text)
}

/**
 * 解析时间戳或日期字符串。
 * 自动模式按数值大小判断秒/毫秒：小于 1e11 视为秒，否则视为毫秒。
 */
export function parseTimestampInput(input: string, unit: TimestampUnit): ParsedTimestamp | null {
  const text = input.trim()
  if (!text) return null

  let milliseconds: number
  if (isNumeric(text)) {
    const value = Number(text)
    if (!Number.isFinite(value)) return null
    const resolved = unit === 'auto' ? (Math.abs(value) >= 1e11 ? 'milliseconds' : 'seconds') : unit
    milliseconds = resolved === 'seconds' ? value * 1000 : value
  } else {
    const match = LOCAL_DATE_PATTERN.exec(text)
    if (match) {
      const [, year, month, day, hour = '0', minute = '0', second = '0'] = match
      milliseconds = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second),
      ).getTime()
    } else {
      milliseconds = Date.parse(text)
    }
  }

  if (!Number.isFinite(milliseconds)) return null
  const date = new Date(milliseconds)
  if (Number.isNaN(date.getTime())) return null
  return {
    date,
    seconds: Math.floor(milliseconds / 1000),
    milliseconds: Math.floor(milliseconds),
  }
}

export function formatLocal(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function formatUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
}

export function formatWeekday(date: Date, locale: 'zh' | 'en'): string {
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'long' }).format(
    date,
  )
}

/** 相对当前时间的描述，如「3 天前」；使用 Intl 自动匹配语言 */
export function formatRelative(date: Date, now: number, locale: 'zh' | 'en'): string {
  const diff = date.getTime() - now
  const absolute = Math.abs(diff)
  const formatter = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', {
    numeric: 'auto',
  })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 365 * 24 * 3600 * 1000],
    ['month', 30 * 24 * 3600 * 1000],
    ['week', 7 * 24 * 3600 * 1000],
    ['day', 24 * 3600 * 1000],
    ['hour', 3600 * 1000],
    ['minute', 60 * 1000],
    ['second', 1000],
  ]
  for (const [unit, unitMilliseconds] of units) {
    if (absolute >= unitMilliseconds || unit === 'second') {
      return formatter.format(Math.round(diff / unitMilliseconds), unit)
    }
  }
  return formatter.format(0, 'second')
}

/** 本地时区偏移，如 UTC+08:00 */
export function formatTimezoneOffset(date: Date): string {
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const absolute = Math.abs(offset)
  return `UTC${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
}
