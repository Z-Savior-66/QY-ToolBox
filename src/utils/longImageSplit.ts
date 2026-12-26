/** 长图切分核心计算：分割线生成、规范化与分段，纯函数便于单测 */

/** 单张图最多切分段数，避免极端参数生成过多分段拖慢预览与打包 */
export const MAX_SPLIT_SEGMENTS = 200

export type SplitMode = 'height' | 'count' | 'manual'

export interface SplitSegment {
  /** 从 0 开始的分段序号 */
  index: number
  /** 起始 y 坐标（含） */
  start: number
  /** 结束 y 坐标（不含） */
  end: number
  height: number
}

/** 规范化分割线：取整、排序、去重，仅保留严格位于 (0, height) 内的线 */
export function normalizeSplitLines(height: number, lines: readonly number[]): number[] {
  if (!Number.isFinite(height) || height <= 1) return []
  const limit = Math.floor(height)
  const unique = new Set<number>()
  for (const line of lines) {
    if (!Number.isFinite(line)) continue
    const y = Math.round(line)
    if (y > 0 && y < limit) unique.add(y)
  }
  return Array.from(unique).sort((a, b) => a - b)
}

/** 按固定高度生成分割线；最后一段不足固定高度时保留剩余部分 */
export function linesByFixedHeight(height: number, step: number): number[] {
  if (!Number.isFinite(height) || !Number.isFinite(step)) return []
  const total = Math.floor(height)
  const size = Math.round(step)
  if (total <= 1 || size <= 0) return []
  const lines: number[] = []
  for (let y = size; y < total; y += size) lines.push(y)
  return lines
}

/** 按等分份数生成分割线，使用累计取整避免累计误差与丢像素 */
export function linesByCount(height: number, count: number): number[] {
  if (!Number.isFinite(height) || !Number.isFinite(count)) return []
  const total = Math.floor(height)
  const parts = Math.floor(count)
  if (total <= 1 || parts < 2) return []
  const lines: number[] = []
  for (let i = 1; i < parts; i++) {
    lines.push(Math.round((i * total) / parts))
  }
  return normalizeSplitLines(total, lines)
}

/** 根据分割线生成连续分段，所有分段高度之和等于原图高度 */
export function segmentsFromLines(height: number, lines: readonly number[]): SplitSegment[] {
  if (!Number.isFinite(height) || height <= 0) return []
  const total = Math.floor(height)
  const bounds = [0, ...normalizeSplitLines(total, lines), total]
  const segments: SplitSegment[] = []
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i]
    const end = bounds[i + 1]
    if (end <= start) continue
    segments.push({ index: segments.length, start, end, height: end - start })
  }
  return segments
}

/** 在指定高度插入一条分割线，返回规范化后的新数组；最多 200 段（199 条分割线） */
export function insertSplitLine(height: number, lines: readonly number[], y: number): number[] {
  const limit = MAX_SPLIT_SEGMENTS - 1
  const normalized = normalizeSplitLines(height, lines)
  if (normalized.length >= limit) return normalized.slice(0, limit)
  return normalizeSplitLines(height, [...normalized, y])
}

/** 按下标移除分割线 */
export function removeSplitLine(lines: readonly number[], index: number): number[] {
  if (index < 0 || index >= lines.length) return [...lines]
  return lines.filter((_, i) => i !== index)
}

/** 拖动第 index 条分割线到 y，限制在相邻分割线之间，不与其他线交叉 */
export function moveSplitLine(
  height: number,
  lines: readonly number[],
  index: number,
  y: number,
): number[] {
  const normalized = normalizeSplitLines(height, lines)
  if (index < 0 || index >= normalized.length) return normalized
  const min = index > 0 ? normalized[index - 1] + 1 : 1
  const max = index < normalized.length - 1 ? normalized[index + 1] - 1 : Math.floor(height) - 1
  if (min > max) return normalized
  const next = Math.max(min, Math.min(max, Math.round(y)))
  const result = [...normalized]
  result[index] = next
  return result
}

/** 生成切分文件序号：段数较多时补零，保证按名称排序与切分顺序一致 */
export function splitPartName(
  baseName: string,
  index: number,
  total: number,
  ext: string,
): string {
  const width = String(Math.max(1, Math.floor(total))).length
  const serial = String(Math.max(0, Math.floor(index)) + 1).padStart(width, '0')
  return `${baseName}-${serial}.${ext}`
}
