/** 单位换算核心：线性单位用「数值 × factor + offset」统一折算到基准单位 */

export interface UnitDef {
  key: string
  symbol: string
  name: { zh: string; en: string }
  /** 换算到基准单位的乘数 */
  factor: number
  /** 换算到基准单位前叠加的偏移（仅温度使用） */
  offset: number
}

export interface UnitCategory {
  key: string
  units: UnitDef[]
  /** 打开分类时默认的源单位与目标单位 key */
  defaultFrom: string
  defaultTo: string
}

/** 由基准单位值反算目标单位值 */
export function fromBase(baseValue: number, target: UnitDef): number {
  return (baseValue - target.offset) / target.factor
}

/** 把某单位的数值折算为基准单位值 */
export function toBase(value: number, source: UnitDef): number {
  return value * source.factor + source.offset
}

/** 两个单位之间直接换算 */
export function convertUnit(value: number, source: UnitDef, target: UnitDef): number {
  return fromBase(toBase(value, source), target)
}

/** 解析用户输入的数值，容忍千分位逗号与首尾空格；无效返回 null */
export function parseInputValue(input: string): number | null {
  const cleaned = input.replace(/[,\s]/g, '')
  if (!cleaned) return null
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

/**
 * 按输入精度输出换算结果，避免浮点噪声与无意义的超长小数。
 * 结果过大或过小时退回指数形式，保证可读性。
 */
export function formatResult(value: number, significant = 10): string {
  if (!Number.isFinite(value)) return ''
  if (value === 0) return '0'
  const magnitude = Math.abs(value)
  if (magnitude >= 1e15 || magnitude < 1e-9) return value.toExponential(6).replace(/\.?0+e/, 'e')
  const rounded = Number(value.toPrecision(significant))
  if (Object.is(rounded, -0)) return '0'
  return String(rounded)
}
