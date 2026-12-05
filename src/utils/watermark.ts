/** 文字水印绘制：PDF 导出与实时预览共用同一套布局逻辑 */
export type TextWatermarkLayout = 'tile' | 'center' | 'corner'

export interface TextWatermarkOptions {
  text: string
  /** PDF 点单位 */
  fontSize: number
  /** 0~1 */
  opacity: number
  color: string
  /** 角度 */
  rotation: number
  layout: TextWatermarkLayout
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return { r: 255, g: 255, b: 255 }
  const value = Number.parseInt(match[1], 16)
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff }
}

/**
 * 在画布上绘制文字水印。
 * scale 表示 1 个 PDF 点对应的画布像素数。
 */
export function drawTextWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: TextWatermarkOptions,
  scale = 1,
): void {
  const { r, g, b } = parseHexColor(options.color)
  const fontSize = Math.max(4, options.fontSize) * scale
  const text = options.text.trim() || '清砚工具箱'
  const angle = (options.rotation * Math.PI) / 180

  ctx.save()
  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = Math.min(1, Math.max(0, options.opacity))
  ctx.fillStyle = `rgb(${r} ${g} ${b})`
  ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (options.layout === 'tile') {
    const textWidth = Math.max(1, ctx.measureText(text).width)
    const stepX = textWidth + fontSize * 2
    const stepY = fontSize * 3
    ctx.translate(width / 2, height / 2)
    ctx.rotate(angle)
    const reach = Math.max(width, height)
    for (let y = -reach; y <= reach; y += stepY) {
      for (let x = -reach; x <= reach; x += stepX) {
        ctx.fillText(text, x, y)
      }
    }
  } else if (options.layout === 'center') {
    ctx.translate(width / 2, height / 2)
    ctx.rotate(angle)
    ctx.fillText(text, 0, 0)
  } else {
    const margin = Math.max(12, fontSize * 0.5)
    ctx.translate(width - margin, height - margin)
    ctx.rotate(angle)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(text, 0, 0)
  }

  ctx.restore()
}
