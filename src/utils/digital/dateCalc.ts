/** 日期计算：日期间隔、日期推算（均按本地日历日处理） */

const DAY_MS = 86_400_000

const pad = (value: number) => String(value).padStart(2, '0')

/** 解析 YYYY-MM-DD，非法日期（如 2 月 30 日）返回 null */
export function parseDateValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

export function formatDateValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayDateValue(): string {
  return formatDateValue(new Date())
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function dayCount(from: Date, to: Date): number {
  return Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS)
}

/** 按日历月加法，日期超出目标月天数时收敛到月末（1 月 31 日 + 1 月 = 2 月末） */
function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime())
  const day = result.getDate()
  result.setDate(1)
  result.setMonth(result.getMonth() + months)
  const daysInMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()
  result.setDate(Math.min(day, daysInMonth))
  return result
}

/** 计算 [start, end] 内的工作日数量（含首尾，仅排除周六周日） */
function countWeekdays(start: Date, end: Date): number {
  const totalDays = dayCount(start, end) + 1
  if (totalDays <= 0) return 0
  const fullWeeks = Math.floor(totalDays / 7)
  let count = fullWeeks * 5
  const remainder = totalDays % 7
  const startWeekday = start.getDay()
  for (let index = 0; index < remainder; index += 1) {
    const weekday = (startWeekday + index) % 7
    if (weekday !== 0 && weekday !== 6) count += 1
  }
  return count
}

export interface DateDiff {
  years: number
  months: number
  days: number
  totalDays: number
  weeks: number
  workdays: number
  reversed: boolean
}

/** 计算两个日期之间的日历差；结束日期早于开始日期时自动交换并标记 reversed */
export function diffDates(startValue: string, endValue: string): DateDiff | null {
  const start = parseDateValue(startValue)
  const end = parseDateValue(endValue)
  if (!start || !end) return null

  const reversed = end.getTime() < start.getTime()
  const [from, to] = reversed ? [end, start] : [start, end]
  const totalDays = dayCount(from, to)

  let totalMonths = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
  if (addMonths(from, totalMonths).getTime() > to.getTime()) totalMonths -= 1
  const anchor = addMonths(from, totalMonths)
  const days = dayCount(anchor, to)

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days,
    totalDays,
    weeks: Math.floor(totalDays / 7),
    workdays: countWeekdays(from, to),
    reversed,
  }
}

export type DateAddUnit = 'day' | 'week' | 'month' | 'year'

/** 在基准日期上增减指定数量的日历单位 */
export function addToDate(
  baseValue: string,
  amounts: { days: number; weeks: number; months: number; years: number },
  direction: 1 | -1,
): Date | null {
  const base = parseDateValue(baseValue)
  if (!base) return null
  const totalMonths = (amounts.years * 12 + amounts.months) * direction
  const totalDays = (amounts.weeks * 7 + amounts.days) * direction
  const withMonths = addMonths(base, totalMonths)
  withMonths.setDate(withMonths.getDate() + totalDays)
  return withMonths
}

export function formatWeekday(date: Date, locale: 'zh' | 'en'): string {
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    weekday: 'long',
  }).format(date)
}
