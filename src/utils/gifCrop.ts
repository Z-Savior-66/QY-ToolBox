/** GIF 裁剪：gifuct-js 解码 + gifenc 重新编码，全部在浏览器本地完成 */
import { decompressFrame, parseGIF } from 'gifuct-js'

export interface GifInfo {
  width: number
  height: number
  frameCount: number
  duration: number
}

export interface GifCropOptions {
  /** 源图像素坐标 */
  x: number
  y: number
  width: number
  height: number
  /** 0 表示保持裁剪后的原始宽度 */
  outputWidth: number
  loop: boolean
}

export const GIF_MAX_FRAMES = 600

export class GifCancelledError extends Error {
  constructor() {
    super('已取消')
    this.name = 'GifCancelledError'
  }
}

function imageFrames(parsed: ReturnType<typeof parseGIF>) {
  return parsed.frames.filter(
    (frame): frame is Extract<(typeof parsed.frames)[number], { image: unknown }> =>
      'image' in frame,
  )
}

/** 读取 GIF 尺寸、帧数与总时长（不解压像素） */
export async function probeGif(file: Blob): Promise<GifInfo> {
  const parsed = parseGIF(await file.arrayBuffer())
  const frames = imageFrames(parsed)
  let durationMs = 0
  for (const frame of frames) {
    const delay = (frame.gce.delay || 10) * 10
    durationMs += Math.max(20, delay)
  }
  return {
    width: parsed.lsd.width,
    height: parsed.lsd.height,
    frameCount: frames.length,
    duration: durationMs / 1000,
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建画布')
  return [canvas, ctx]
}

/** 按裁剪区域逐帧重新编码 GIF，保留透明通道与帧延时 */
export async function cropGif(
  file: Blob,
  options: GifCropOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const parsed = parseGIF(await file.arrayBuffer())
  const frames = imageFrames(parsed)
  if (!frames.length) throw new Error('GIF 没有可处理的帧')
  if (frames.length > GIF_MAX_FRAMES) throw new Error('GIF 帧数过多')

  const sourceWidth = parsed.lsd.width
  const sourceHeight = parsed.lsd.height
  const cropX = clamp(Math.round(options.x), 0, Math.max(0, sourceWidth - 1))
  const cropY = clamp(Math.round(options.y), 0, Math.max(0, sourceHeight - 1))
  const cropWidth = clamp(Math.round(options.width), 1, sourceWidth - cropX)
  const cropHeight = clamp(Math.round(options.height), 1, sourceHeight - cropY)
  const outputWidth = clamp(
    Math.round(options.outputWidth > 0 ? options.outputWidth : cropWidth),
    1,
    4096,
  )
  const outputHeight = Math.max(1, Math.round((cropHeight * outputWidth) / cropWidth))

  const [canvas, ctx] = canvas2d(sourceWidth, sourceHeight)
  const [patchCanvas, patchCtx] = canvas2d(1, 1)
  const [, cropCtx] = canvas2d(outputWidth, outputHeight)
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
  const encoder = GIFEncoder()

  let previousDisposal = 0
  let previousRect: { left: number; top: number; width: number; height: number } | null = null
  let savedBeforeFrame: HTMLCanvasElement | null = null

  for (let index = 0; index < frames.length; index++) {
    if (shouldCancel?.()) throw new GifCancelledError()
    const raw = frames[index]
    const frame = decompressFrame(raw, parsed.gct, true)

    // 先执行上一帧的 disposal，再绘制当前帧
    if (index > 0) {
      if (previousDisposal === 2 && previousRect) {
        ctx.clearRect(previousRect.left, previousRect.top, previousRect.width, previousRect.height)
      } else if (previousDisposal === 3 && savedBeforeFrame) {
        ctx.clearRect(0, 0, sourceWidth, sourceHeight)
        ctx.drawImage(savedBeforeFrame, 0, 0)
      }
    }

    if (frame.disposalType === 3) {
      const [snapshot, snapshotCtx] = canvas2d(sourceWidth, sourceHeight)
      snapshotCtx.drawImage(canvas, 0, 0)
      savedBeforeFrame = snapshot
    }

    patchCanvas.width = Math.max(1, frame.dims.width)
    patchCanvas.height = Math.max(1, frame.dims.height)
    patchCtx.putImageData(
      new ImageData(new Uint8ClampedArray(frame.patch), frame.dims.width, frame.dims.height),
      0,
      0,
    )
    ctx.drawImage(patchCanvas, frame.dims.left, frame.dims.top)

    cropCtx.clearRect(0, 0, outputWidth, outputHeight)
    cropCtx.drawImage(
      canvas,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      outputWidth,
      outputHeight,
    )
    const imageData = cropCtx.getImageData(0, 0, outputWidth, outputHeight)

    let hasAlpha = false
    for (let i = 3; i < imageData.data.length; i += 4) {
      if (imageData.data[i] < 255) {
        hasAlpha = true
        break
      }
    }

    const palette = hasAlpha
      ? quantize(imageData.data, 256, { format: 'rgba4444', oneBitAlpha: true })
      : quantize(imageData.data, 256)
    const indexed = hasAlpha
      ? applyPalette(imageData.data, palette, 'rgba4444')
      : applyPalette(imageData.data, palette)

    let transparentIndex = -1
    if (hasAlpha) {
      for (let i = 0; i < palette.length; i++) {
        if (palette[i][3] === 0) {
          transparentIndex = i
          break
        }
      }
    }

    encoder.writeFrame(indexed, outputWidth, outputHeight, {
      palette,
      delay: Math.max(20, Math.round(frame.delay)),
      repeat: index === 0 ? (options.loop ? 0 : -1) : undefined,
      ...(transparentIndex >= 0 ? { transparent: true, transparentIndex } : {}),
    })

    previousDisposal = frame.disposalType
    previousRect = frame.dims
    onProgress?.((index + 1) / frames.length)
  }

  encoder.finish()
  return new Blob([encoder.bytes()], { type: 'image/gif' })
}
