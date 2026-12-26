import { describe, expect, it } from 'vitest'
import {
  MAX_SPLIT_SEGMENTS,
  insertSplitLine,
  linesByCount,
  linesByFixedHeight,
  moveSplitLine,
  normalizeSplitLines,
  removeSplitLine,
  segmentsFromLines,
  splitPartName,
} from '@/utils/longImageSplit'

describe('normalizeSplitLines', () => {
  it('取整、排序、去重并过滤越界分割线', () => {
    expect(normalizeSplitLines(1000, [600, 200.4, 200, 0, 1000, -5, 1500])).toEqual([200, 600])
    expect(normalizeSplitLines(1000, [999.6])).toEqual([])
    expect(normalizeSplitLines(1, [1])).toEqual([])
    expect(normalizeSplitLines(0, [1, 2])).toEqual([])
    expect(normalizeSplitLines(100, [Number.NaN, Number.POSITIVE_INFINITY])).toEqual([])
  })
})

describe('linesByFixedHeight', () => {
  it('按固定高度生成分割线，最后一段保留余数', () => {
    expect(linesByFixedHeight(1000, 300)).toEqual([300, 600, 900])
    expect(linesByFixedHeight(1000, 250)).toEqual([250, 500, 750])
    expect(linesByFixedHeight(1000, 1000)).toEqual([])
    expect(linesByFixedHeight(1000, 1500)).toEqual([])
    expect(linesByFixedHeight(1000, 0)).toEqual([])
    expect(linesByFixedHeight(1000, -10)).toEqual([])
    expect(linesByFixedHeight(1000, Number.NaN)).toEqual([])
    expect(linesByFixedHeight(1000, 333.6)).toEqual([334, 668])
  })
})

describe('linesByCount', () => {
  it('按等分份数生成取整分割线', () => {
    expect(linesByCount(1000, 3)).toEqual([333, 667])
    expect(linesByCount(1080, 2)).toEqual([540])
    expect(linesByCount(1000, 5)).toEqual([200, 400, 600, 800])
    expect(linesByCount(1000, 1)).toEqual([])
    expect(linesByCount(1000, 0)).toEqual([])
    expect(linesByCount(1000, Number.NaN)).toEqual([])
  })

  it('份数超过像素高度时不会产生空分段或重复分割线', () => {
    const lines = linesByCount(5, 10)
    expect(lines).toEqual([1, 2, 3, 4])
    const segments = segmentsFromLines(5, lines)
    expect(segments).toHaveLength(5)
    expect(segments.every((segment) => segment.height === 1)).toBe(true)
  })
})

describe('segmentsFromLines', () => {
  it('分段首尾相接、覆盖整张图且高度之和等于原图高度', () => {
    const segments = segmentsFromLines(1000, [333, 667])
    expect(segments).toEqual([
      { index: 0, start: 0, end: 333, height: 333 },
      { index: 1, start: 333, end: 667, height: 334 },
      { index: 2, start: 667, end: 1000, height: 333 },
    ])
    expect(segments.reduce((sum, segment) => sum + segment.height, 0)).toBe(1000)
  })

  it('没有分割线时返回整张图组成的单个分段', () => {
    expect(segmentsFromLines(800, [])).toEqual([
      { index: 0, start: 0, end: 800, height: 800 },
    ])
    expect(segmentsFromLines(0, [100])).toEqual([])
  })

  it('忽略乱序、重复与越界的分割线', () => {
    const segments = segmentsFromLines(600, [400, 200, 200, 0, 600, 900])
    expect(segments.map((segment) => [segment.start, segment.end])).toEqual([
      [0, 200],
      [200, 400],
      [400, 600],
    ])
  })
})

describe('手动分割线增删与拖动', () => {
  it('插入分割线时自动规范化并拒绝越界位置', () => {
    expect(insertSplitLine(1000, [500], 250)).toEqual([250, 500])
    expect(insertSplitLine(1000, [500], 500)).toEqual([500])
    expect(insertSplitLine(1000, [500], 0)).toEqual([500])
    expect(insertSplitLine(1000, [500], 1000)).toEqual([500])
    expect(insertSplitLine(1000, [], 333.7)).toEqual([334])
  })

  it('分割线数量达到上限时不再新增，最多切分 200 段', () => {
    const full = Array.from({ length: MAX_SPLIT_SEGMENTS - 1 }, (_, i) => i + 1)
    const result = insertSplitLine(1000, full, 500.4)
    expect(result).toHaveLength(MAX_SPLIT_SEGMENTS - 1)
    expect(result).toEqual(full)
    expect(segmentsFromLines(1000, result)).toHaveLength(MAX_SPLIT_SEGMENTS)

    const below = full.slice(0, -1)
    const added = insertSplitLine(1000, below, 900)
    expect(added).toHaveLength(MAX_SPLIT_SEGMENTS - 1)
  })

  it('按下标移除分割线，越界下标返回副本', () => {
    const lines = [200, 500, 800]
    expect(removeSplitLine(lines, 1)).toEqual([200, 800])
    expect(removeSplitLine(lines, -1)).toEqual([200, 500, 800])
    expect(removeSplitLine(lines, 5)).toEqual([200, 500, 800])
    expect(removeSplitLine(lines, 1)).not.toBe(lines)
  })

  it('拖动分割线时限制在相邻分割线之间', () => {
    const lines = [200, 500, 800]
    expect(moveSplitLine(1000, lines, 1, 600)).toEqual([200, 600, 800])
    // 不能越过上一条线
    expect(moveSplitLine(1000, lines, 1, 50)).toEqual([200, 201, 800])
    // 不能越过下一条线
    expect(moveSplitLine(1000, lines, 1, 950)).toEqual([200, 799, 800])
    // 首尾分割线的边界为图像边缘
    expect(moveSplitLine(1000, lines, 0, -20)).toEqual([1, 500, 800])
    expect(moveSplitLine(1000, lines, 2, 1200)).toEqual([200, 500, 999])
    expect(moveSplitLine(1000, lines, 3, 100)).toEqual(lines)
    expect(moveSplitLine(1000, lines, 1, 600.4)).toEqual([200, 600, 800])
  })
})

describe('splitPartName', () => {
  it('按总段数位数补零生成文件名', () => {
    expect(splitPartName('长图', 0, 5, 'png')).toBe('长图-1.png')
    expect(splitPartName('长图', 8, 9, 'jpg')).toBe('长图-9.jpg')
    expect(splitPartName('长图', 0, 12, 'webp')).toBe('长图-01.webp')
    expect(splitPartName('长图', 11, 12, 'png')).toBe('长图-12.png')
    expect(splitPartName('长图', 199, MAX_SPLIT_SEGMENTS, 'png')).toBe('长图-200.png')
  })
})
