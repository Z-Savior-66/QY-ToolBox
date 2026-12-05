/** SVG 解析与栅格化（浏览器本地完成） */
import { decodeImage } from './image'

export interface SvgInfo {
  width: number
  height: number
  viewBox: { x: number; y: number; width: number; height: number } | null
}

export interface SvgRasterOptions {
  width: number
  height: number
  /** null 表示透明背景 */
  background: string | null
}

function parseLength(value: string | null): number {
  if (!value) return 0
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** 读取 SVG 文本与固有尺寸，缺少宽高时回退到 viewBox */
export async function parseSvgFile(file: Blob): Promise<{ text: string; info: SvgInfo }> {
  const text = await file.text()
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (doc.querySelector('parsererror')) throw new Error('SVG 解析失败')
  const svg = doc.documentElement
  if (svg.tagName.toLowerCase() !== 'svg') throw new Error('不是有效的 SVG 文件')

  const viewBoxValue = svg.getAttribute('viewBox')
  const parts = viewBoxValue?.trim().split(/[\s,]+/).map(Number) ?? []
  const viewBox =
    parts.length === 4 && parts.every((part) => Number.isFinite(part)) && parts[2] > 0 && parts[3] > 0
      ? { x: parts[0], y: parts[1], width: parts[2], height: parts[3] }
      : null

  let width = parseLength(svg.getAttribute('width'))
  let height = parseLength(svg.getAttribute('height'))
  if (!width && viewBox) width = viewBox.width
  if (!height && viewBox) height = viewBox.height
  if (!width && !height) {
    width = 512
    height = 512
  } else if (!width && height) {
    width = viewBox ? (height * viewBox.width) / viewBox.height : height
  } else if (!height && width) {
    height = viewBox ? (width * viewBox.height) / viewBox.width : width
  }

  return { text, info: { width, height, viewBox } }
}

/** 将 SVG 绘制到 Canvas 并导出 PNG */
export async function rasterizeSvg(
  text: string,
  options: SvgRasterOptions,
): Promise<Blob> {
  const width = Math.max(1, Math.round(options.width))
  const height = Math.max(1, Math.round(options.height))
  const blob = new Blob([text], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const image = await decodeImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建画布')
    if (options.background) {
      ctx.fillStyle = options.background
      ctx.fillRect(0, 0, width, height)
    }
    ctx.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('PNG 导出失败'))),
        'image/png',
      )
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
