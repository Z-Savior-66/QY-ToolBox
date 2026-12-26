/** 涂抹遮罩的像素级绘制：画笔与橡皮擦共用，坐标与直径为图像像素 */

export interface MaskPoint {
  x: number
  y: number
}

interface StampResult {
  changed: boolean
}

function stampCircle(
  mask: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  value: number,
  result: StampResult,
) {
  const r2 = radius * radius
  const x0 = Math.max(0, Math.floor(cx - radius))
  const x1 = Math.min(width - 1, Math.ceil(cx + radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const y1 = Math.min(height - 1, Math.ceil(cy + radius))
  for (let py = y0; py <= y1; py++) {
    const oy = py + 0.5 - cy
    const row = py * width
    for (let px = x0; px <= x1; px++) {
      const ox = px + 0.5 - cx
      if (ox * ox + oy * oy > r2) continue
      const index = row + px
      if (mask[index] !== value) {
        mask[index] = value
        result.changed = true
      }
    }
  }
}

/**
 * 在掩码上绘制一段圆形画笔笔迹（含起点与终点圆帽）。
 * erase 为 true 时清除遮罩，否则置为 1。返回是否改动了掩码。
 */
export function strokeMask(
  mask: Uint8Array,
  width: number,
  height: number,
  from: MaskPoint,
  to: MaskPoint,
  diameter: number,
  erase = false,
): boolean {
  if (width <= 0 || height <= 0 || mask.length !== width * height) return false
  if (!Number.isFinite(diameter) || diameter <= 0) return false
  const radius = diameter / 2
  const value = erase ? 0 : 1
  const result: StampResult = { changed: false }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  const step = Math.max(0.75, radius * 0.35)
  const steps = Math.max(1, Math.ceil(length / step))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    stampCircle(
      mask,
      width,
      height,
      from.x + dx * t,
      from.y + dy * t,
      radius,
      value,
      result,
    )
  }
  return result.changed
}

export function clearMask(mask: Uint8Array): void {
  mask.fill(0)
}

export function cloneMask(mask: Uint8Array): Uint8Array {
  return new Uint8Array(mask)
}
