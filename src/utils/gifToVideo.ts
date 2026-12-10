/** GIF 转视频：gifuct-js 逐帧合成画面，再由 Mediabunny 编码为 MP4 / WebM */
import { decompressFrame, parseGIF } from 'gifuct-js'
import type { VideoOutputFormat, VideoQuality } from './video'

export interface GifVideoOptions {
  format: Extract<VideoOutputFormat, 'mp4' | 'webm'>
  quality: VideoQuality
  /** 循环次数，1 表示只播放一遍 */
  repeat: number
  /** 透明区域填充色 */
  background: string
}

export type GifVideoErrorCode = 'invalid' | 'frames' | 'duration' | 'encode'

export class GifVideoError extends Error {
  code: GifVideoErrorCode

  constructor(code: GifVideoErrorCode, message: string) {
    super(message)
    this.name = 'GifVideoError'
    this.code = code
  }
}

export const GIF_VIDEO_MAX_FRAMES = 600
export const GIF_VIDEO_MAX_SECONDS = 180

function imageFrames(parsed: ReturnType<typeof parseGIF>) {
  return parsed.frames.filter(
    (frame): frame is Extract<(typeof parsed.frames)[number], { image: unknown }> =>
      'image' in frame,
  )
}

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new GifVideoError('encode', '无法创建画布')
  return [canvas, ctx]
}

/** 解码 GIF 并编码为无声视频；透明像素由指定背景色填充 */
export async function gifToVideo(
  file: Blob,
  options: GifVideoOptions,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  let parsed: ReturnType<typeof parseGIF>
  try {
    parsed = parseGIF(await file.arrayBuffer())
  } catch {
    throw new GifVideoError('invalid', 'GIF 文件无法解析')
  }
  const frames = imageFrames(parsed)
  if (!frames.length) throw new GifVideoError('invalid', 'GIF 没有可用的图像帧')
  if (frames.length > GIF_VIDEO_MAX_FRAMES) {
    throw new GifVideoError('frames', 'GIF 帧数过多')
  }

  const sourceWidth = Math.max(1, parsed.lsd.width)
  const sourceHeight = Math.max(1, parsed.lsd.height)
  // H.264 / VP9 的 4:2:0 编码要求偶数尺寸，取整到偶数即可避免编码器拒绝
  const outputWidth = Math.max(2, Math.floor(sourceWidth / 2) * 2)
  const outputHeight = Math.max(2, Math.floor(sourceHeight / 2) * 2)
  const repeat = Math.max(1, Math.min(20, Math.round(options.repeat)))

  let loopDuration = 0
  for (const frame of frames) loopDuration += Math.max(0.02, (frame.gce.delay || 10) / 100)
  const totalDuration = loopDuration * repeat
  if (totalDuration > GIF_VIDEO_MAX_SECONDS) {
    throw new GifVideoError('duration', '生成时长过长')
  }

  const mb = await import('mediabunny')
  const format =
    options.format === 'webm' ? new mb.WebMOutputFormat() : new mb.Mp4OutputFormat()
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const videoSource = new mb.VideoSampleSource({
    codec: options.format === 'webm' ? 'vp9' : 'avc',
    quality: new mb.Quality(options.quality),
  })
  const averageFps = Math.min(60, Math.max(1, frames.length / Math.max(0.02, loopDuration)))
  output.addVideoTrack(videoSource, { frameRate: averageFps })
  await output.start()

  const [canvas, ctx] = canvas2d(sourceWidth, sourceHeight)
  const [encoderCanvas, encoderCtx] = canvas2d(outputWidth, outputHeight)
  const [patchCanvas, patchCtx] = canvas2d(1, 1)
  let previousDisposal = 0
  let previousRect: { left: number; top: number; width: number; height: number } | null = null
  let savedBeforeFrame: HTMLCanvasElement | null = null
  let timestamp = 0
  const totalFrames = frames.length * repeat
  let processed = 0

  try {
    for (let loop = 0; loop < repeat; loop += 1) {
      previousDisposal = 0
      previousRect = null
      savedBeforeFrame = null
      ctx.clearRect(0, 0, sourceWidth, sourceHeight)

      for (const raw of frames) {
        const frame = decompressFrame(raw, parsed.gct, true)

        if (previousDisposal === 2 && previousRect) {
          ctx.clearRect(previousRect.left, previousRect.top, previousRect.width, previousRect.height)
        } else if (previousDisposal === 3 && savedBeforeFrame) {
          ctx.clearRect(0, 0, sourceWidth, sourceHeight)
          ctx.drawImage(savedBeforeFrame, 0, 0)
        }

        if (frame.disposalType === 3) {
          const [snapshot, snapshotCtx] = canvas2d(sourceWidth, sourceHeight)
          snapshotCtx.drawImage(canvas, 0, 0)
          savedBeforeFrame = snapshot
        }

        patchCanvas.width = Math.max(1, frame.dims.width)
        patchCanvas.height = Math.max(1, frame.dims.height)
        patchCtx.putImageData(
          new ImageData(
            new Uint8ClampedArray(frame.patch),
            frame.dims.width,
            frame.dims.height,
          ),
          0,
          0,
        )
        ctx.drawImage(patchCanvas, frame.dims.left, frame.dims.top)

        const duration = Math.max(0.02, frame.delay / 1000)
        encoderCtx.fillStyle = options.background
        encoderCtx.fillRect(0, 0, outputWidth, outputHeight)
        encoderCtx.drawImage(canvas, 0, 0, outputWidth, outputHeight)

        const sample = new mb.VideoSample(encoderCanvas, { timestamp, duration })
        await videoSource.add(sample)
        sample.close()

        timestamp += duration
        processed += 1
        onProgress?.(Math.min(0.96, (processed / totalFrames) * 0.96))

        previousDisposal = frame.disposalType
        previousRect = frame.dims
      }
    }

    onProgress?.(0.98)
    await output.finalize()
  } catch (error) {
    if (error instanceof GifVideoError) throw error
    throw new GifVideoError('encode', '视频编码失败')
  }

  if (!target.buffer) throw new GifVideoError('encode', '视频导出失败')
  onProgress?.(1)
  return new Blob([target.buffer], {
    type: options.format === 'webm' ? 'video/webm' : 'video/mp4',
  })
}
