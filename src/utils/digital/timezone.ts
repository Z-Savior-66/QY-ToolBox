export interface TimeParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formatterCache.set(timeZone, formatter)
  }
  return formatter
}

/** 取某个时区下的日历时间分量 */
export function getZonedParts(date: Date, timeZone: string): TimeParts {
  const parts = partsFormatter(timeZone).formatToParts(date)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  }
}

function partsToUtcValue(parts: TimeParts): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
}

/**
 * 把某个时区的墙上时间转换为绝对时间。
 * 通过比较格式化结果迭代求偏移，可正确处理夏令时；不存在的本地时间返回 null。
 */
export function zonedTimeToDate(parts: TimeParts, timeZone: string): Date | null {
  const target = partsToUtcValue(parts)
  let guess = target
  for (let index = 0; index < 4; index++) {
    const actual = getZonedParts(new Date(guess), timeZone)
    const diff = target - partsToUtcValue(actual)
    if (diff === 0) return new Date(guess)
    guess += diff
  }
  const actual = getZonedParts(new Date(guess), timeZone)
  return partsToUtcValue(actual) === target ? new Date(guess) : null
}

const FALLBACK_ZONES = [
  'UTC',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Singapore',
  'Asia/Bangkok',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
]

/** 浏览器支持的 IANA 时区列表；当前时区与 UTC 始终排在最前 */
export function listTimeZones(): string[] {
  const supportedValuesOf = (
    Intl as unknown as { supportedValuesOf?: (key: 'timeZone') => string[] }
  ).supportedValuesOf
  const supported = supportedValuesOf ? supportedValuesOf.call(Intl, 'timeZone') : []
  const list = supported.length ? [...supported] : [...FALLBACK_ZONES]
  // supportedValuesOf 不保证包含 UTC，手动补齐
  const preferred = [currentTimeZone()]
  if (preferred[0] !== 'UTC') preferred.push('UTC')
  for (const zone of preferred) {
    const index = list.indexOf(zone)
    if (index >= 0) list.splice(index, 1)
  }
  return [...preferred, ...list]
}

export function currentTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/** 时区相对 UTC 的偏移（分钟） */
export function zoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone)
  return Math.round((partsToUtcValue(parts) - date.getTime()) / 60000)
}

export function formatOffset(minutes: number): string {
  const sign = minutes >= 0 ? '+' : '-'
  const abs = Math.abs(minutes)
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
}

export function formatZoned(
  date: Date,
  timeZone: string,
  locale: 'zh' | 'en',
  options: { withOffset?: boolean } = {},
): string {
  const text = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date)
  if (!options.withOffset) return text
  return `${text} (${formatOffset(zoneOffsetMinutes(date, timeZone))})`
}

/** 用于 datetime-local 输入框的本地格式 YYYY-MM-DDTHH:mm:ss */
export function toDateTimeLocalValue(parts: TimeParts): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`
}

export function parseDateTimeLocalValue(value: string): TimeParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? 0),
  }
}
