/** 视频区域遮挡效果：参考 FFmpeg delogo/boxblur 的浏览器实现 */
export type RegionEffectMode = 'blur' | 'mosaic' | 'fill'

export interface RegionEffectOptions {
  /** 归一化坐标（0~1） */
  x: number
  y: number
  width: number
  height: number
  mode: RegionEffectMode
  /** 模糊半径 / 马赛克块大小（像素） */
  strength: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function averageBorderColor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
): [number, number, number] {
  const left = Math.max(0, x - 1)
  const top = Math.max(0, y - 1)
  const right = Math.min(canvasWidth, x + width + 1)
  const bottom = Math.min(canvasHeight, y + height + 1)
  const ringWidth = right - left
  const ringHeight = bottom - top
  if (ringWidth <= 0 || ringHeight <= 0) return [0, 0, 0]
  const data = ctx.getImageData(left, top, ringWidth, ringHeight).data
  const regionX = x - left
  const regionY = y - top
  let r = 0
  let g = 0
  let b = 0
  let count = 0
  for (let row = 0; row < ringHeight; row++) {
    const inRegionRow = row >= regionY && row < regionY + height
    for (let col = 0; col < ringWidth; col++) {
      const inRegionCol = col >= regionX && col < regionX + width
      if (inRegionRow && inRegionCol) continue
      const index = (row * ringWidth + col) * 4
      r += data[index]
      g += data[index + 1]
      b += data[index + 2]
      count++
    }
  }
  if (!count) return [0, 0, 0]
  return [r / count, g / count, b / count]
}

/**
 * 创建逐帧区域处理函数，复用临时画布避免每帧分配。
 * 区域坐标基于输出画布，由归一化坐标换算。
 */
export function createRegionEffect(options: RegionEffectOptions) {
  let temp: HTMLCanvasElement | null = null
  let tempCtx: CanvasRenderingContext2D | null = null

  function ensureTemp(width: number, height: number) {
    if (!temp) {
      temp = document.createElement('canvas')
      tempCtx = temp.getContext('2d', { willReadFrequently: true })
    }
    if (temp.width !== width || temp.height !== height) {
      temp.width = width
      temp.height = height
    }
    return tempCtx
  }

  return (ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number) => {
    const x = clamp(Math.round(options.x * canvasWidth), 0, canvasWidth - 1)
    const y = clamp(Math.round(options.y * canvasHeight), 0, canvasHeight - 1)
    const width = clamp(Math.round(options.width * canvasWidth), 1, canvasWidth - x)
    const height = clamp(Math.round(options.height * canvasHeight), 1, canvasHeight - y)
    if (width < 2 || height < 2) return

    if (options.mode === 'fill') {
      const [r, g, b] = averageBorderColor(ctx, x, y, width, height, canvasWidth, canvasHeight)
      ctx.save()
      ctx.fillStyle = `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
      ctx.fillRect(x, y, width, height)
      ctx.restore()
      return
    }

    const strength = Math.max(1, Math.round(options.strength))

    if (options.mode === 'mosaic') {
      const block = Math.max(2, strength)
      const smallWidth = Math.max(1, Math.ceil(width / block))
      const smallHeight = Math.max(1, Math.ceil(height / block))
      const smallCtx = ensureTemp(smallWidth, smallHeight)
      if (!smallCtx) return
      smallCtx.clearRect(0, 0, smallWidth, smallHeight)
      smallCtx.drawImage(ctx.canvas, x, y, width, height, 0, 0, smallWidth, smallHeight)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(temp!, 0, 0, smallWidth, smallHeight, x, y, width, height)
      ctx.restore()
      return
    }

    // 模糊：向外多取一圈像素，避免边缘出现透明/黑边
    const pad = Math.max(2, strength * 2)
    const sourceX = Math.max(0, x - pad)
    const sourceY = Math.max(0, y - pad)
    const sourceWidth = Math.min(canvasWidth - sourceX, width + pad * 2)
    const sourceHeight = Math.min(canvasHeight - sourceY, height + pad * 2)
    const tempCtx2 = ensureTemp(sourceWidth, sourceHeight)
    if (!tempCtx2) return
    tempCtx2.clearRect(0, 0, sourceWidth, sourceHeight)
    tempCtx2.drawImage(
      ctx.canvas,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      sourceWidth,
      sourceHeight,
    )
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, width, height)
    ctx.clip()
    ctx.filter = `blur(${strength}px)`
    ctx.drawImage(temp!, 0, 0, sourceWidth, sourceHeight, sourceX, sourceY, sourceWidth, sourceHeight)
    ctx.filter = 'none'
    ctx.restore()
  }
}
