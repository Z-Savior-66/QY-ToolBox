import { describe, expect, it, vi } from 'vitest'
import { clearMask, cloneMask, strokeMask } from '@/utils/brushMask'
import { SnapshotHistory, snapshotChangedPixels } from '@/utils/editHistory'
import { countMaskedPixels, hasMaskedPixels, teleaInpaint } from '@/utils/inpaint'

function solidImage(width: number, height: number, rgba: [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgba[0]
    data[i * 4 + 1] = rgba[1]
    data[i * 4 + 2] = rgba[2]
    data[i * 4 + 3] = rgba[3]
  }
  return data
}

function pixelAt(data: Uint8ClampedArray, width: number, x: number, y: number) {
  const i = (y * width + x) * 4
  return [data[i], data[i + 1], data[i + 2], data[i + 3]]
}

function makeMask(width: number, height: number, rect: [number, number, number, number]) {
  const mask = new Uint8Array(width * height)
  const [x0, y0, x1, y1] = rect
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) mask[y * width + x] = 1
  }
  return mask
}

describe('teleaInpaint', () => {
  it('用周围颜色填补纯色图中的掩码区域', () => {
    const width = 20
    const height = 20
    const source = solidImage(width, height, [200, 80, 40, 255])
    const mask = makeMask(width, height, [8, 8, 12, 12])
    const output = teleaInpaint(source, width, height, mask, { radius: 4 })

    for (let y = 8; y < 12; y++) {
      for (let x = 8; x < 12; x++) {
        const [r, g, b, a] = pixelAt(output, width, x, y)
        expect(Math.abs(r - 200)).toBeLessThanOrEqual(1)
        expect(Math.abs(g - 80)).toBeLessThanOrEqual(1)
        expect(Math.abs(b - 40)).toBeLessThanOrEqual(1)
        expect(a).toBe(255)
      }
    }
  })

  it('不修改掩码外的像素，也不修改输入数组', () => {
    const width = 16
    const height = 12
    const source = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < width * height; i++) {
      source[i * 4] = (i * 7) % 256
      source[i * 4 + 1] = (i * 13) % 256
      source[i * 4 + 2] = (i * 29) % 256
      source[i * 4 + 3] = 255
    }
    const original = new Uint8ClampedArray(source)
    const mask = makeMask(width, height, [5, 4, 9, 8])
    const output = teleaInpaint(source, width, height, mask)

    expect(Array.from(source)).toEqual(Array.from(original))
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (mask[y * width + x]) continue
        expect(pixelAt(output, width, x, y)).toEqual(pixelAt(source, width, x, y))
      }
    }
  })

  it('在水平渐变图上沿两侧颜色平滑插值', () => {
    const width = 40
    const height = 20
    const source = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const value = Math.round((x / (width - 1)) * 255)
        const i = (y * width + x) * 4
        source[i] = value
        source[i + 1] = value
        source[i + 2] = value
        source[i + 3] = 255
      }
    }
    // 中间挖一条竖向空洞，左右两侧像素足够还原渐变
    const mask = makeMask(width, height, [18, 0, 22, height])
    const output = teleaInpaint(source, width, height, mask, { radius: 6 })

    let maxError = 0
    for (let y = 2; y < height - 2; y += 3) {
      for (let x = 18; x < 22; x++) {
        const expected = Math.round((x / (width - 1)) * 255)
        const [r] = pixelAt(output, width, x, y)
        maxError = Math.max(maxError, Math.abs(r - expected))
      }
    }
    expect(maxError).toBeLessThan(30)
    // 还原顺序应跟随渐变方向
    const left = pixelAt(output, width, 18, 10)[0]
    const right = pixelAt(output, width, 21, 10)[0]
    expect(right).toBeGreaterThan(left)
  })

  it('同时修复多处不相连的空洞并处理图像边缘的掩码', () => {
    const width = 24
    const height = 24
    const source = solidImage(width, height, [10, 120, 220, 255])
    const mask = makeMask(width, height, [4, 4, 7, 7])
    for (let y = 14; y < 18; y++) {
      for (let x = 16; x < 20; x++) mask[y * width + x] = 1
    }
    // 贴边的掩码区域
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) mask[y * width + x] = 1
    }
    const output = teleaInpaint(source, width, height, mask, { radius: 5 })
    for (const [x, y] of [
      [5, 5],
      [17, 15],
      [0, 0],
      [2, 2],
    ]) {
      const [r, g, b, a] = pixelAt(output, width, x, y)
      expect(Math.abs(r - 10)).toBeLessThanOrEqual(2)
      expect(Math.abs(g - 120)).toBeLessThanOrEqual(2)
      expect(Math.abs(b - 220)).toBeLessThanOrEqual(2)
      expect(a).toBe(255)
    }
  })

  it('遮挡细长物体时用两侧背景覆盖，而不是保留原像素', () => {
    const width = 30
    const height = 30
    const source = solidImage(width, height, [230, 230, 230, 255])
    // 中心一条深色竖线，模拟待消除的杂物
    for (let y = 0; y < height; y++) {
      for (let x = 13; x < 17; x++) {
        const i = (y * width + x) * 4
        source[i] = 20
        source[i + 1] = 20
        source[i + 2] = 20
      }
    }
    const mask = makeMask(width, height, [12, 0, 18, height])
    const output = teleaInpaint(source, width, height, mask, { radius: 5 })
    for (let y = 0; y < height; y++) {
      for (let x = 12; x < 18; x++) {
        const [r] = pixelAt(output, width, x, y)
        expect(r).toBeGreaterThan(215)
      }
    }
  })

  it('空掩码与全图掩码时返回原图副本', () => {
    const width = 8
    const height = 8
    const source = solidImage(width, height, [1, 2, 3, 255])
    const empty = teleaInpaint(source, width, height, new Uint8Array(width * height))
    expect(Array.from(empty)).toEqual(Array.from(source))
    expect(empty).not.toBe(source)

    const fullMask = new Uint8Array(width * height).fill(1)
    const full = teleaInpaint(source, width, height, fullMask)
    expect(Array.from(full)).toEqual(Array.from(source))
  })

  it('按进度回调报告单调递增的进度并以 1 结束', () => {
    const width = 32
    const height = 32
    const source = solidImage(width, height, [100, 100, 100, 255])
    const mask = makeMask(width, height, [10, 10, 22, 22])
    const progress: number[] = []
    teleaInpaint(source, width, height, mask, {
      onProgress: (value) => progress.push(value),
    })
    expect(progress.length).toBeGreaterThan(1)
    expect(progress[progress.length - 1]).toBe(1)
    for (let i = 1; i < progress.length; i++) {
      expect(progress[i]).toBeGreaterThanOrEqual(progress[i - 1])
    }
  })

  it('参数或尺寸不合法时抛出错误', () => {
    const source = solidImage(4, 4, [0, 0, 0, 255])
    const mask = new Uint8Array(16)
    expect(() => teleaInpaint(source, 0, 4, mask)).toThrow()
    expect(() => teleaInpaint(source, 4, 4, new Uint8Array(15))).toThrow()
    expect(() => teleaInpaint(new Uint8ClampedArray(10), 4, 4, mask)).toThrow()
  })

  it('修复同步写入像素后不再触发多余进度', () => {
    const width = 12
    const height = 12
    const source = solidImage(width, height, [50, 60, 70, 255])
    const mask = makeMask(width, height, [5, 5, 7, 7])
    const spy = vi.fn()
    teleaInpaint(source, width, height, mask, { onProgress: spy })
    expect(spy).toHaveBeenCalled()
    expect(spy.mock.calls[spy.mock.calls.length - 1][0]).toBe(1)
  })
})

describe('strokeMask / mask helpers', () => {
  it('沿线段绘制连续圆形笔迹，不产生断裂', () => {
    const width = 40
    const height = 20
    const mask = new Uint8Array(width * height)
    const changed = strokeMask(mask, width, height, { x: 5.5, y: 10.5 }, { x: 35.5, y: 10.5 }, 4)
    expect(changed).toBe(true)
    for (let x = 6; x <= 35; x++) {
      expect(mask[10 * width + x]).toBe(1)
    }
    expect(mask[0]).toBe(0)
    expect(countMaskedPixels(mask)).toBeGreaterThan(0)
    expect(hasMaskedPixels(mask)).toBe(true)
  })

  it('起点与终点都有圆形笔帽', () => {
    const width = 20
    const height = 20
    const mask = new Uint8Array(width * height)
    strokeMask(mask, width, height, { x: 10.5, y: 10.5 }, { x: 10.5, y: 10.5 }, 6)
    // 半径 3，正上方 2.5 像素处应被覆盖
    expect(mask[8 * width + 10]).toBe(1)
    expect(mask[6 * width + 10]).toBe(0)
  })

  it('橡皮擦只清除笔迹范围内像素并返回是否改动', () => {
    const width = 20
    const height = 20
    const mask = new Uint8Array(width * height)
    strokeMask(mask, width, height, { x: 5, y: 5 }, { x: 15, y: 5 }, 6)
    const countAfterPaint = countMaskedPixels(mask)
    expect(countAfterPaint).toBeGreaterThan(0)

    expect(strokeMask(mask, width, height, { x: 5, y: 5 }, { x: 15, y: 5 }, 6, true)).toBe(true)
    expect(countMaskedPixels(mask)).toBe(0)
    // 再次擦除没有改动
    expect(strokeMask(mask, width, height, { x: 5, y: 5 }, { x: 15, y: 5 }, 6, true)).toBe(false)
  })

  it('画笔超出图像边界时自动裁剪，不越界写入', () => {
    const width = 10
    const height = 10
    const mask = new Uint8Array(width * height)
    expect(strokeMask(mask, width, height, { x: -5, y: 5 }, { x: 5, y: 5 }, 4)).toBe(true)
    expect(mask[5 * width]).toBe(1)
    expect(mask.length).toBe(100)
    expect(strokeMask(mask, width, height, { x: 50, y: 50 }, { x: 60, y: 50 }, 4)).toBe(false)
  })

  it('clearMask 与 cloneMask 独立操作副本', () => {
    const mask = new Uint8Array(10).fill(1)
    const copy = cloneMask(mask)
    clearMask(mask)
    expect(hasMaskedPixels(mask)).toBe(false)
    expect(hasMaskedPixels(copy)).toBe(true)
  })
})

describe('SnapshotHistory', () => {
  it('支持撤销、重做与清空', () => {
    const history = new SnapshotHistory<number>()
    history.push(1)
    history.push(2)
    expect(history.canUndo).toBe(true)
    expect(history.canRedo).toBe(false)
    expect(history.undo(3)).toBe(2)
    expect(history.undo(2)).toBe(1)
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(true)
    expect(history.redo(1)).toBe(2)
    expect(history.canUndo).toBe(true)
    expect(history.peekUndo()).toBe(1)

    history.push(9)
    expect(history.canRedo).toBe(false)
    expect(history.peekRedo()).toBeNull()
    history.clear()
    expect(history.canUndo).toBe(false)
  })

  it('超过条目上限时丢弃最旧的撤销记录', () => {
    const history = new SnapshotHistory<number>({ maxEntries: 3 })
    for (let i = 1; i <= 5; i++) history.push(i)
    expect(history.undoSize).toBe(3)
    expect(history.undo(6)).toBe(5)
    expect(history.undo(5)).toBe(4)
    expect(history.undo(4)).toBe(3)
    expect(history.canUndo).toBe(false)
  })

  it('按字节预算裁剪并限制重做栈大小', () => {
    const history = new SnapshotHistory<number>({
      maxEntries: 10,
      maxBytes: 10,
      sizeOf: (value) => value,
    })
    history.push(4)
    history.push(4)
    history.push(4)
    // 最多保留两条 4 字节快照，合计不超过预算
    expect(history.undoSize).toBe(2)
    const undone = history.undo(4)
    expect(undone).toBe(4)
    expect(history.redoSize).toBe(1)
    // 重做栈超出预算时会被裁剪
    expect(history.redo(4)).toBe(4)
    expect(history.redoSize).toBe(0)
  })

  it('单条快照超出字节预算时保留兜底，不把栈清空', () => {
    const history = new SnapshotHistory<number>({
      maxEntries: 10,
      maxBytes: 10,
      sizeOf: (value) => value,
    })
    history.push(100)
    expect(history.undoSize).toBe(1)
    expect(history.peekUndo()).toBe(100)
    history.undo(20)
    expect(history.redoSize).toBe(1)
    expect(history.peekRedo()).toBe(20)
    history.redo(100)
    expect(history.undoSize).toBe(1)
    expect(history.peekUndo()).toBe(100)
  })

  it('redo 压回撤销栈后按预算对称裁剪', () => {
    const history = new SnapshotHistory<number>({
      maxEntries: 10,
      maxBytes: 10,
      sizeOf: (value) => value,
    })
    history.push(4)
    history.push(4)
    expect(history.undoSize).toBe(2)
    expect(history.undo(4)).toBe(4)
    expect(history.undoSize).toBe(1)
    // 重做压回的当前状态远超预算，应丢弃最旧的撤销记录
    expect(history.redo(100)).toBe(4)
    expect(history.undoSize).toBe(1)
    expect(history.peekUndo()).toBe(100)
    expect(history.canRedo).toBe(false)
  })
})

describe('snapshotChangedPixels', () => {
  it('仅带像素的快照需要重新编码结果', () => {
    expect(snapshotChangedPixels({ base: new Uint8ClampedArray(4) })).toBe(true)
    expect(snapshotChangedPixels({ base: null })).toBe(false)
  })
})
