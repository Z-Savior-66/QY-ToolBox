/** 百分比计算与数值展示 */

/** 去掉浮点运算噪声，最多保留 10 位有效小数 */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return ''
  const rounded = Number(value.toPrecision(12))
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

/** percent% of value */
export function percentOf(percent: number, value: number): number {
  return (percent / 100) * value
}

/** value 占 total 的百分比；total 为 0 时返回 null */
export function percentRatio(value: number, total: number): number | null {
  if (total === 0) return null
  return (value / total) * 100
}

/** 从 from 变化到 to 的百分比；from 为 0 时返回 null */
export function percentChange(from: number, to: number): number | null {
  if (from === 0) return null
  return ((to - from) / from) * 100
}

/** 按百分比增减后的值：percent 为正表示增加，为负表示减少 */
export function adjustByPercent(value: number, percent: number): number {
  return value * (1 + percent / 100)
}
