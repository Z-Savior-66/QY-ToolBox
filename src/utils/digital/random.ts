/** 基于 Web Crypto 的均匀随机数生成 */

function randomUint32(): number {
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return buffer[0]
}

/** [0, 2^53) 内的均匀随机整数 */
function random53(): number {
  const high = randomUint32() >>> 11
  const low = randomUint32()
  return high * 0x100000000 + low
}

/** [0, 1) 内的均匀随机小数 */
function randomUnit(): number {
  return random53() / 2 ** 53
}

/** [min, max] 闭区间内的均匀随机整数 */
export function randomInteger(min: number, max: number): number {
  const span = max - min + 1
  if (!Number.isSafeInteger(span) || span <= 0) throw new Error('INVALID_RANGE')
  if (span <= 0x100000000) {
    const limit = Math.floor(0x100000000 / span) * span
    let value = randomUint32()
    while (value >= limit) value = randomUint32()
    return min + (value % span)
  }
  const limit = Math.floor(2 ** 53 / span) * span
  let value = random53()
  while (value >= limit) value = random53()
  return min + (value % span)
}

export function randomDecimal(min: number, max: number, decimals: number): number {
  const factor = 10 ** Math.max(0, Math.min(10, decimals))
  const value = min + randomUnit() * (max - min)
  return Math.round(value * factor) / factor
}

export type RandomError = 'invalidRange' | 'uniqueExceedsRange' | 'rangeTooLarge'

export interface RandomRequest {
  min: number
  max: number
  count: number
  unique: boolean
  integer: boolean
  decimals: number
}

export interface RandomResponse {
  values: number[]
  error?: RandomError
}

/** 生成随机数列表；整数唯一模式下保证结果不重复 */
export function generateRandomValues(request: RandomRequest): RandomResponse {
  const { min, max, count, unique, integer, decimals } = request
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    return { values: [], error: 'invalidRange' }
  }
  const total = Math.max(1, Math.min(1000, Math.round(count) || 1))

  if (!integer) {
    return {
      values: Array.from({ length: total }, () => randomDecimal(min, max, decimals)),
    }
  }

  const intMin = Math.ceil(min)
  const intMax = Math.floor(max)
  if (intMin > intMax) return { values: [], error: 'invalidRange' }
  const span = intMax - intMin + 1
  if (!Number.isSafeInteger(span)) return { values: [], error: 'rangeTooLarge' }

  if (!unique) {
    return {
      values: Array.from({ length: total }, () => randomInteger(intMin, intMax)),
    }
  }

  if (total > span) return { values: [], error: 'uniqueExceedsRange' }

  // 范围较小时用部分洗牌，避免唯一采样的尾部重试
  if (span <= 100_000) {
    const pool = Array.from({ length: span }, (_, index) => intMin + index)
    for (let index = 0; index < total; index += 1) {
      const swapIndex = index + randomInteger(0, span - 1 - index)
      const current = pool[index]
      pool[index] = pool[swapIndex]
      pool[swapIndex] = current
    }
    return { values: pool.slice(0, total) }
  }

  const chosen = new Set<number>()
  while (chosen.size < total) chosen.add(randomInteger(intMin, intMax))
  return { values: [...chosen] }
}
