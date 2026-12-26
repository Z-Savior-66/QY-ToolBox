/**
 * Telea 快速行进图像修复（Fast Marching Method Inpainting）。
 * 纯函数实现，不依赖 DOM，可在主线程单测或在 Web Worker 中运行。
 *
 * 思路：从掩码边界向内按到达时间 T 推进，每修复一个像素，
 * 用邻域内已知像素按方向、距离与到达时间差加权平均得到新颜色。
 */

export interface InpaintOptions {
  /** 采样半径（图像像素），默认 5 */
  radius?: number
  /** 进度回调，参数范围 0~1 */
  onProgress?: (progress: number) => void
}

const KNOWN = 0
const BAND = 1
const INSIDE = 2
const INF = 1e9

function clampRadius(radius: number | undefined): number {
  if (!Number.isFinite(radius)) return 5
  return Math.max(1, Math.min(32, Math.floor(radius as number)))
}

/** 判断掩码中是否还有待修复像素 */
export function hasMaskedPixels(mask: Uint8Array): boolean {
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) return true
  }
  return false
}

/** 统计待修复像素数量 */
export function countMaskedPixels(mask: Uint8Array): number {
  let count = 0
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) count++
  }
  return count
}

/** 对掩码标记区域执行 Telea 修复，返回新的 RGBA 像素数组，不修改原数组 */
export function teleaInpaint(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  options: InpaintOptions = {},
): Uint8ClampedArray {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('INVALID_DIMENSIONS')
  }
  const size = width * height
  if (source.length !== size * 4) throw new Error('INVALID_SOURCE_LENGTH')
  if (mask.length !== size) throw new Error('INVALID_MASK_LENGTH')

  const output = new Uint8ClampedArray(source)
  const radius = clampRadius(options.radius)
  const report = options.onProgress

  const total = countMaskedPixels(mask)
  if (total === 0) {
    report?.(1)
    return output
  }
  // 整张图都被遮住时没有可参考的已知像素，直接返回原图
  if (total === size) {
    report?.(1)
    return output
  }

  const T = new Float32Array(size)
  const flag = new Uint8Array(size)
  for (let i = 0; i < size; i++) {
    if (mask[i]) {
      flag[i] = INSIDE
      T[i] = INF
    }
  }

  /** 用已确定（KNOWN）邻居求解程函方程 |∇T| = 1 */
  function solveT(x: number, y: number): number {
    const idx = y * width + x
    let left = INF
    let right = INF
    let up = INF
    let down = INF
    if (x > 0 && flag[idx - 1] === KNOWN) left = T[idx - 1]
    if (x < width - 1 && flag[idx + 1] === KNOWN) right = T[idx + 1]
    if (y > 0 && flag[idx - width] === KNOWN) up = T[idx - width]
    if (y < height - 1 && flag[idx + width] === KNOWN) down = T[idx + width]
    const a = Math.min(left, right)
    const b = Math.min(up, down)
    if (a >= INF && b >= INF) return INF
    if (a >= INF) return b + 1
    if (b >= INF) return a + 1
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    if (hi - lo >= 1) return lo + 1
    const diff = a - b
    return (a + b + Math.sqrt(Math.max(0, 2 - diff * diff))) / 2
  }

  // 二叉最小堆，按 T 值排序；同一像素可能因 T 降低而重复入堆，弹出时丢弃过期项
  const heap: number[] = []

  function heapPush(index: number) {
    let i = heap.length
    heap.push(index)
    const key = T[index]
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (T[heap[parent]] <= key) break
      heap[i] = heap[parent]
      i = parent
    }
    heap[i] = index
  }

  function heapPop(): number {
    const top = heap[0]
    const last = heap.pop() as number
    const length = heap.length
    if (length > 0) {
      const key = T[last]
      let i = 0
      for (;;) {
        let child = i * 2 + 1
        if (child >= length) break
        if (child + 1 < length && T[heap[child + 1]] < T[heap[child]]) child++
        if (T[heap[child]] >= key) break
        heap[i] = heap[child]
        i = child
      }
      heap[i] = last
    }
    return top
  }

  // 将所有紧邻已知区域的掩码像素加入窄带
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      if (flag[idx] !== INSIDE) continue
      const touchesKnown =
        (x > 0 && flag[idx - 1] === KNOWN) ||
        (x < width - 1 && flag[idx + 1] === KNOWN) ||
        (y > 0 && flag[idx - width] === KNOWN) ||
        (y < height - 1 && flag[idx + width] === KNOWN)
      if (!touchesKnown) continue
      const t = solveT(x, y)
      if (t < INF) {
        T[idx] = t
        flag[idx] = BAND
        heapPush(idx)
      }
    }
  }

  const reportEvery = Math.max(1, Math.floor(total / 100))
  let processed = 0

  while (heap.length > 0) {
    const p = heapPop()
    if (flag[p] !== BAND) continue
    const x = p % width
    const y = (p - x) / width
    const tp = T[p]

    // 用已知与窄带像素的 T 估计梯度方向，指向掩码内部
    let leftT = INF
    let rightT = INF
    let upT = INF
    let downT = INF
    if (x > 0 && flag[p - 1] !== INSIDE) leftT = T[p - 1]
    if (x < width - 1 && flag[p + 1] !== INSIDE) rightT = T[p + 1]
    if (y > 0 && flag[p - width] !== INSIDE) upT = T[p - width]
    if (y < height - 1 && flag[p + width] !== INSIDE) downT = T[p + width]
    let gx = 0
    let gy = 0
    if (leftT < INF && rightT < INF) gx = (rightT - leftT) / 2
    else if (rightT < INF) gx = rightT - tp
    else if (leftT < INF) gx = tp - leftT
    if (upT < INF && downT < INF) gy = (downT - upT) / 2
    else if (downT < INF) gy = downT - tp
    else if (upT < INF) gy = tp - upT
    const glen = Math.hypot(gx, gy)
    const hasNormal = glen > 1e-6
    const nx = hasNormal ? gx / glen : 0
    const ny = hasNormal ? gy / glen : 0

    const x0 = Math.max(0, x - radius)
    const x1 = Math.min(width - 1, x + radius)
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height - 1, y + radius)
    const r2Limit = (radius + 0.5) * (radius + 0.5)

    let sumR = 0
    let sumG = 0
    let sumB = 0
    let sumA = 0
    let sumW = 0

    for (let qy = y0; qy <= y1; qy++) {
      const dy = y - qy
      const row = qy * width
      for (let qx = x0; qx <= x1; qx++) {
        if (qx === x && qy === y) continue
        const q = row + qx
        if (flag[q] !== KNOWN) continue
        const dx = x - qx
        const r2 = dx * dx + dy * dy
        if (r2 > r2Limit) continue
        const dist = Math.sqrt(r2)
        const dir = hasNormal ? Math.abs(dx * nx + dy * ny) / dist : 1
        if (dir <= 0) continue
        const weight = dir / (r2 * (1 + Math.abs(tp - T[q])))
        if (weight <= 0) continue
        const q4 = q * 4
        sumR += output[q4] * weight
        sumG += output[q4 + 1] * weight
        sumB += output[q4 + 2] * weight
        sumA += output[q4 + 3] * weight
        sumW += weight
      }
    }

    const p4 = p * 4
    if (sumW > 0) {
      output[p4] = sumR / sumW
      output[p4 + 1] = sumG / sumW
      output[p4 + 2] = sumB / sumW
      output[p4 + 3] = sumA / sumW
    } else {
      // 方向权重全为 0 时退回邻域内已知像素的等权平均
      let fr = 0
      let fg = 0
      let fb = 0
      let fa = 0
      let fn = 0
      for (let qy = y0; qy <= y1; qy++) {
        const row = qy * width
        for (let qx = x0; qx <= x1; qx++) {
          if (qx === x && qy === y) continue
          const q = row + qx
          if (flag[q] !== KNOWN) continue
          const q4 = q * 4
          fr += output[q4]
          fg += output[q4 + 1]
          fb += output[q4 + 2]
          fa += output[q4 + 3]
          fn++
        }
      }
      if (fn > 0) {
        output[p4] = fr / fn
        output[p4 + 1] = fg / fn
        output[p4 + 2] = fb / fn
        output[p4 + 3] = fa / fn
      }
    }

    // 颜色写入后再标记为 KNOWN，供后续像素采样
    flag[p] = KNOWN
    processed++
    if (processed % reportEvery === 0) report?.(processed / total)

    // 用当前像素更新四邻域的到达时间
    const relax = (qx: number, qy: number) => {
      if (qx < 0 || qy < 0 || qx >= width || qy >= height) return
      const q = qy * width + qx
      if (flag[q] === KNOWN) return
      const t = solveT(qx, qy)
      if (t < T[q]) {
        T[q] = t
        if (flag[q] === INSIDE) flag[q] = BAND
        heapPush(q)
      }
    }
    relax(x - 1, y)
    relax(x + 1, y)
    relax(x, y - 1)
    relax(x, y + 1)
  }

  report?.(1)
  return output
}
