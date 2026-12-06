/** 人民币金额转中文大写（财务规范） */

export type RmbError = 'empty' | 'format' | 'precision' | 'tooLarge'

export interface RmbResult {
  text: string
  error?: RmbError
}

const DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
const SMALL_UNITS = ['', '拾', '佰', '仟']
const GROUP_UNITS = ['', '万', '亿', '万亿']
const MAX_INTEGER_DIGITS = 16

/** 四位以内数字转大写，内部连续零合并为一个「零」 */
function fourDigitToChinese(group: string): string {
  let result = ''
  let pendingZero = false
  for (let index = 0; index < group.length; index += 1) {
    const digit = Number(group[index])
    if (digit === 0) {
      if (result) pendingZero = true
      continue
    }
    if (pendingZero) {
      result += '零'
      pendingZero = false
    }
    result += DIGITS[digit] + SMALL_UNITS[group.length - 1 - index]
  }
  return result
}

/** 整数字符串按四位分组转大写 */
function integerToChinese(integer: string): string {
  const trimmed = integer.replace(/^0+/, '')
  if (!trimmed) return '零'

  const groups: string[] = []
  for (let end = trimmed.length; end > 0; end -= 4) {
    groups.unshift(trimmed.slice(Math.max(0, end - 4), end))
  }

  let result = ''
  let pendingZero = false
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index]
    const unit = GROUP_UNITS[groups.length - 1 - index]
    if (Number(group) === 0) {
      if (result) pendingZero = true
      continue
    }
    // 跨组补零：本组高位为零，或中间存在整组为零
    if (result && (pendingZero || group[0] === '0')) result += '零'
    result += fourDigitToChinese(group) + unit
    pendingZero = false
  }
  return result
}

/** 规范化用户输入：去除千分位、空白与货币符号 */
function normalizeAmount(input: string): string {
  return input
    .replace(/[,，\s¥￥]/g, '')
    .replace(/^人民币/, '')
    .replace(/元$/, '')
}

export function toRmbUpper(input: string): RmbResult {
  const normalized = normalizeAmount(input)
  if (!normalized) return { text: '', error: 'empty' }
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { text: '', error: 'format' }
  }

  const negative = normalized.startsWith('-')
  const unsigned = negative ? normalized.slice(1) : normalized
  const [integerPart = '0', decimalPart = ''] = unsigned.split('.')
  if (decimalPart.length > 2) return { text: '', error: 'precision' }
  if (integerPart.replace(/^0+/, '').length > MAX_INTEGER_DIGITS) {
    return { text: '', error: 'tooLarge' }
  }

  const integerDigits = integerPart.replace(/^0+/, '') || '0'
  const integerText = integerToChinese(integerDigits)
  const jiao = Number(decimalPart[0] ?? '0')
  const fen = Number(decimalPart[1] ?? '0')
  const hasInteger = integerDigits !== '0'

  let text = ''
  if (hasInteger) text += `${integerText}元`

  if (jiao === 0 && fen === 0) {
    text = hasInteger ? `${text}整` : '零元整'
  } else {
    if (jiao > 0) text += `${DIGITS[jiao]}角`
    if (fen > 0) {
      if (jiao === 0 && hasInteger) text += '零'
      text += `${DIGITS[fen]}分`
    } else {
      text += '整'
    }
  }

  return { text: `${negative ? '负' : ''}${text}` }
}

/** 小写金额格式化：保留两位小数并添加千分位 */
export function formatAmountLower(input: string): string {
  const normalized = normalizeAmount(input)
  const value = Number(normalized)
  if (!normalized || !Number.isFinite(value)) return ''
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}
