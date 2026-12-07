/** 视频处理核心：基于 Mediabunny + WebCodecs，全部在浏览器本地完成 */
import { decodeAudioFile, getAudioContext } from './audio'
import type { InputAudioTrack } from 'mediabunny'

export type VideoOutputFormat = 'mp4' | 'webm' | 'mov' | 'mkv'
export type VideoCodec = 'avc' | 'vp9' | 'av1'
export type VideoQuality = 'low' | 'medium' | 'high' | 'very-high'
export type VideoFit = 'contain' | 'cover' | 'fill'

export interface VideoInfo {
  duration: number
  width: number
  height: number
  codec: string
  hasAudio: boolean
  audioCodec: string
  sampleRate: number
  channels: number
}

export interface VideoConvertOptions {
  format: VideoOutputFormat
  codec: VideoCodec
  quality: VideoQuality
  /** 目标宽度，0/undefined 表示原始 */
  width?: number
  /** 目标高度，0/undefined 表示按比例计算 */
  height?: number
  fit?: VideoFit
  keepAudio: boolean
  audioBitrate?: number
  trim?: { start: number; end: number }
}

export interface VideoFrameOptions extends VideoConvertOptions {
  frameRate?: number
}

export interface VideoGifOptions {
  start: number
  end: number
  fps: number
  width: number
  loop: boolean
}

export interface AddAudioOptions {
  /** 是否与原音频混合；false 表示替换原音频 */
  mixOriginal: boolean
  originalVolume: number
  audioVolume: number
  /** 新音频在视频时间轴上的起始秒数 */
  audioStart: number
  /** 新音频较短时是否循环铺满视频 */
  loopAudio: boolean
  audioBitrate: number
}

export interface VideoSpeedOptions extends VideoFrameOptions {
  /** 播放速度倍率，0.25–4 */
  speed: number
}

export interface VideoFrameExtractOptions {
  start: number
  end: number
  /** interval 模式下的抽帧间隔（秒） */
  interval: number
  /** count 模式下均匀抽取的帧数 */
  count: number
  mode: 'interval' | 'count'
  /** 输出宽度，0 表示原始宽度 */
  width: number
  format: 'jpeg' | 'png'
}

export interface ExtractedVideoFrame {
  time: number
  blob: Blob
}

export class VideoCancelledError extends Error {
  constructor() {
    super('已取消')
    this.name = 'VideoCancelledError'
  }
}

export const VIDEO_FORMAT_META: Record<
  VideoOutputFormat,
  { extension: string; mime: string; label: string }
> = {
  mp4: { extension: 'mp4', mime: 'video/mp4', label: 'MP4' },
  webm: { extension: 'webm', mime: 'video/webm', label: 'WebM' },
  mov: { extension: 'mov', mime: 'video/quicktime', label: 'MOV' },
  mkv: { extension: 'mkv', mime: 'video/x-matroska', label: 'MKV' },
}

const AUDIO_CODEC: Record<VideoOutputFormat, 'aac' | 'opus'> = {
  mp4: 'aac',
  mov: 'aac',
  webm: 'opus',
  mkv: 'opus',
}

type MbModule = typeof import('mediabunny')

async function loadMedia(): Promise<MbModule> {
  return import('mediabunny')
}

function createOutputFormat(mb: MbModule, format: VideoOutputFormat) {
  switch (format) {
    case 'webm':
      return new mb.WebMOutputFormat()
    case 'mov':
      return new mb.MovOutputFormat()
    case 'mkv':
      return new mb.MkvOutputFormat()
    default:
      return new mb.Mp4OutputFormat()
  }
}

async function registerAudioEncoder(format: VideoOutputFormat) {
  if (format === 'mp4' || format === 'mov') {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
  }
}

/** 读取视频基本信息 */
export async function probeVideo(file: Blob): Promise<VideoInfo> {
  const mb = await loadMedia()
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const video = await input.getPrimaryVideoTrack()
  if (!video) throw new Error('无法读取视频轨道')
  const audio = await input.getPrimaryAudioTrack()
  return {
    duration: await video.computeDuration(),
    width: video.displayWidth,
    height: video.displayHeight,
    codec: video.codec ?? '',
    hasAudio: Boolean(audio),
    audioCodec: audio?.codec ?? '',
    sampleRate: audio?.sampleRate ?? 0,
    channels: audio?.numberOfChannels ?? 0,
  }
}

/** 格式转换 / 压缩 / 裁剪 / 缩放统一走 Conversion */
export async function convertVideo(
  file: Blob,
  options: VideoConvertOptions,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const mb = await loadMedia()
  await registerAudioEncoder(options.format)
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const audioTrack = await input.getPrimaryAudioTrack()
  const format = createOutputFormat(mb, options.format)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const keepAudio = options.keepAudio && Boolean(audioTrack)

  const conversion = await mb.Conversion.init({
    input,
    output,
    video: {
      codec: options.codec,
      quality: new mb.Quality(options.quality),
      ...(options.width ? { width: Math.round(options.width) } : {}),
      ...(options.height ? { height: Math.round(options.height) } : {}),
      ...(options.width && options.height ? { fit: options.fit ?? 'contain' } : {}),
    },
    audio: keepAudio
      ? {
          codec: AUDIO_CODEC[options.format],
          bitrate: Math.round((options.audioBitrate ?? 192) * 1000),
        }
      : { discard: true },
    ...(options.trim ? { trim: options.trim } : {}),
  })
  if (!conversion.isValid) throw new Error('当前格式组合无法转换')
  if (onProgress) conversion.onProgress = (progress) => onProgress(progress)
  await conversion.execute()
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}

/** 无音轨输出时的兜底编码，仅在无法直接复制视频包时使用 */
const FALLBACK_VIDEO_CODEC: Record<VideoOutputFormat, VideoCodec> = {
  mp4: 'avc',
  webm: 'vp9',
  mov: 'avc',
  mkv: 'avc',
}

/** 去除视频音轨：优先直接复制视频包，不重新编码画面 */
export async function removeVideoAudio(
  file: Blob,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const mb = await loadMedia()
  const formatKey = inferVideoFormat(file as File)
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const format = createOutputFormat(mb, formatKey)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const conversion = await mb.Conversion.init({
    input,
    output,
    video: { codec: FALLBACK_VIDEO_CODEC[formatKey], quality: new mb.Quality('medium') },
    audio: { discard: true },
  })
  if (!conversion.isValid) throw new Error('当前视频格式无法移除音轨')
  if (shouldCancel?.()) throw new VideoCancelledError()
  conversion.onProgress = (value) => onProgress?.(value)
  await conversion.execute()
  if (shouldCancel?.()) throw new VideoCancelledError()
  onProgress?.(1)
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}

/** 视频变速：按倍率重排画面时间戳，音频用 playbackRate 同步变速 */
export async function changeVideoSpeed(
  file: Blob,
  options: VideoSpeedOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const mb = await loadMedia()
  await registerAudioEncoder(options.format)
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const audioTrack = await input.getPrimaryAudioTrack()
  const speed = Math.min(4, Math.max(0.25, options.speed))
  const sourceDuration = await videoTrack.computeDuration()
  const duration = sourceDuration / speed
  const size = getTargetSize(
    { width: videoTrack.displayWidth, height: videoTrack.displayHeight },
    options,
  )

  const format = createOutputFormat(mb, options.format)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const stats = await videoTrack.computePacketStats(100)
  const videoSource = new mb.VideoSampleSource({
    codec: options.codec,
    quality: new mb.Quality(options.quality),
  })
  output.addVideoTrack(videoSource, {
    frameRate: Math.min(120, ((stats.averagePacketRate || 30) * speed) || 30),
  })
  const keepAudio = options.keepAudio && Boolean(audioTrack)
  const audioSource = keepAudio
    ? new mb.AudioBufferSource({
        codec: AUDIO_CODEC[options.format],
        bitrate: Math.round((options.audioBitrate ?? 192) * 1000),
      })
    : null
  if (audioSource) output.addAudioTrack(audioSource)
  await output.start()

  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建视频画布')
  const sink = new mb.CanvasSink(videoTrack, {
    width: size.width,
    height: size.height,
    fit: options.fit ?? 'contain',
  })

  for await (const frame of sink.canvases(0, sourceDuration)) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(frame.canvas, 0, 0, size.width, size.height)
    const sample = new mb.VideoSample(canvas, {
      timestamp: frame.timestamp / speed,
      duration: frame.duration / speed,
    })
    await videoSource.add(sample)
    sample.close()
    onProgress?.(Math.min(0.92, (frame.timestamp / Math.max(0.001, sourceDuration)) * 0.92))
  }

  if (audioSource && audioTrack) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    const original = await extractOriginalAudio(mb, input, sourceDuration)
    if (original) {
      const rate = 48000
      const length = Math.max(1, Math.ceil(duration * rate))
      const audioCtx = new OfflineAudioContext(2, length, rate)
      const source = audioCtx.createBufferSource()
      source.buffer = original
      source.playbackRate.value = speed
      source.connect(audioCtx.destination)
      source.start(0)
      const rendered = await audioCtx.startRendering()
      await audioSource.add(rendered)
    }
  }

  onProgress?.(0.97)
  await output.finalize()
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}

/** 按时间点抽帧，返回 JPEG/PNG 图片 Blob */
export async function extractVideoFrames(
  file: Blob,
  options: VideoFrameExtractOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<ExtractedVideoFrame[]> {
  const mb = await loadMedia()
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const duration = await videoTrack.computeDuration()
  const start = Math.max(0, Math.min(options.start, duration - 0.04))
  const end = Math.max(start + 0.04, Math.min(options.end, duration))
  const times: number[] = []
  if (options.mode === 'count') {
    const count = Math.min(300, Math.max(1, Math.round(options.count)))
    for (let index = 0; index < count; index++) {
      times.push(count === 1 ? (start + end) / 2 : start + ((end - start) * index) / (count - 1))
    }
  } else {
    const interval = Math.max(0.04, options.interval)
    for (let time = start; time <= end + 0.001 && times.length < 300; time += interval) {
      times.push(time)
    }
  }
  if (!times.length) throw new Error('没有可抽取的帧')

  const width = options.width > 0 ? Math.min(3840, Math.round(options.width)) : undefined
  const sink = new mb.CanvasSink(videoTrack, {
    ...(width ? { width } : {}),
    fit: 'contain',
  })
  const mime = options.format === 'png' ? 'image/png' : 'image/jpeg'
  const frames: ExtractedVideoFrame[] = []
  let index = 0
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    if (frame) {
      const canvas = document.createElement('canvas')
      canvas.width = frame.canvas.width
      canvas.height = frame.canvas.height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('无法创建抽帧画布')
      ctx.drawImage(frame.canvas, 0, 0)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error('抽帧导出失败'))),
          mime,
          0.92,
        )
      })
      frames.push({ time: times[index] ?? frame.timestamp, blob })
    }
    index++
    onProgress?.(index / times.length)
  }
  if (!frames.length) throw new Error('没有可抽取的帧')
  return frames
}

/** 音频统一重采样为 48kHz 双声道，便于合并与编码 */
function resampleAudioBuffer(buffer: AudioBuffer): AudioBuffer {
  const rate = 48000
  const channels = 2
  const length = Math.max(1, Math.round((buffer.length * rate) / buffer.sampleRate))
  const ctx = getAudioContext()
  const output = ctx.createBuffer(channels, length, rate)
  for (let c = 0; c < channels; c++) {
    const source = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
    const target = output.getChannelData(c)
    for (let i = 0; i < length; i++) {
      const pos = (i * buffer.sampleRate) / rate
      const i0 = Math.floor(pos)
      const i1 = Math.min(source.length - 1, i0 + 1)
      const frac = pos - i0
      target[i] = source[i0] * (1 - frac) + source[i1] * frac
    }
  }
  return output
}

function createSilence(seconds: number): AudioBuffer {
  const length = Math.max(1, Math.ceil(seconds * 48000))
  return getAudioContext().createBuffer(2, length, 48000)
}

/** 把一条音轨按时间轴加入输出，并补齐静音 */
async function addAudioTrack(
  mb: MbModule,
  audioSource: InstanceType<MbModule['AudioBufferSource']>,
  track: InputAudioTrack | null,
  clipDuration: number,
) {
  if (!track) {
    if (clipDuration > 0) await audioSource.add(createSilence(clipDuration))
    return
  }
  const sink = new mb.AudioBufferSink(track)
  let cursor = 0
  for await (const wrapped of sink.buffers(0, clipDuration)) {
    const start = Math.max(0, wrapped.timestamp)
    if (start > cursor + 0.002) {
      await audioSource.add(createSilence(start - cursor))
    }
    const buffer = resampleAudioBuffer(wrapped.buffer)
    await audioSource.add(buffer)
    cursor = Math.max(cursor, start + buffer.duration)
  }
  if (cursor < clipDuration - 0.002) {
    await audioSource.add(createSilence(clipDuration - cursor))
  }
}

function getTargetSize(
  info: Pick<VideoInfo, 'width' | 'height'>,
  options: Pick<VideoConvertOptions, 'width' | 'height'>,
) {
  const width = options.width && options.width > 0 ? Math.round(options.width) : 0
  const height = options.height && options.height > 0 ? Math.round(options.height) : 0
  if (width && height) return { width, height }
  if (width) return { width, height: Math.max(2, Math.round((width * info.height) / info.width)) }
  if (height) return { width: Math.max(2, Math.round((height * info.width) / info.height)), height }
  return { width: info.width, height: info.height }
}

/**
 * 逐帧处理视频（用于水印等）：解码 → 绘制到 Canvas → 编码。
 * 音频会重新编码并补齐到视频时长。
 */
export async function processVideoFrames(
  file: Blob,
  options: VideoFrameOptions,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const mb = await loadMedia()
  await registerAudioEncoder(options.format)
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const audioTrack = await input.getPrimaryAudioTrack()
  const duration = await videoTrack.computeDuration()
  const size = getTargetSize(
    { width: videoTrack.displayWidth, height: videoTrack.displayHeight },
    options,
  )

  const format = createOutputFormat(mb, options.format)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const stats = await videoTrack.computePacketStats(100)
  const videoSource = new mb.VideoSampleSource({
    codec: options.codec,
    quality: new mb.Quality(options.quality),
  })
  output.addVideoTrack(videoSource, {
    frameRate: (options.frameRate ?? stats.averagePacketRate) || 30,
  })

  const keepAudio = options.keepAudio && Boolean(audioTrack)
  const audioSource = keepAudio
    ? new mb.AudioBufferSource({
        codec: AUDIO_CODEC[options.format],
        bitrate: Math.round((options.audioBitrate ?? 192) * 1000),
      })
    : null
  if (audioSource) output.addAudioTrack(audioSource)
  await output.start()

  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建视频画布')
  const sink = new mb.CanvasSink(videoTrack, {
    width: size.width,
    height: size.height,
    fit: options.fit ?? 'contain',
  })

  for await (const frame of sink.canvases(0, duration)) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(frame.canvas, 0, 0, size.width, size.height)
    draw(ctx, size.width, size.height, frame.timestamp)
    const sample = new mb.VideoSample(canvas, {
      timestamp: frame.timestamp,
      duration: frame.duration,
    })
    await videoSource.add(sample)
    sample.close()
    onProgress?.(Math.min(0.92, (frame.timestamp / Math.max(0.001, duration)) * 0.92))
  }

  if (audioSource && audioTrack) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    await addAudioTrack(mb, audioSource, audioTrack, duration)
  }
  onProgress?.(0.97)
  await output.finalize()
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}

/** 合并多个视频：统一尺寸、逐段拼接，音频按时间轴补齐 */
export async function mergeVideos(
  files: Blob[],
  options: VideoFrameOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  if (!files.length) throw new Error('没有可合并的视频')
  const mb = await loadMedia()
  await registerAudioEncoder(options.format)
  const infos = await Promise.all(files.map((file) => probeVideo(file)))
  const size = getTargetSize(infos[0], options)
  const totalDuration = Math.max(0.01, infos.reduce((sum, info) => sum + info.duration, 0))

  const format = createOutputFormat(mb, options.format)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const videoSource = new mb.VideoSampleSource({
    codec: options.codec,
    quality: new mb.Quality(options.quality),
  })
  output.addVideoTrack(videoSource, { frameRate: options.frameRate ?? 30 })
  const keepAudio = options.keepAudio && infos.some((info) => info.hasAudio)
  const audioSource = keepAudio
    ? new mb.AudioBufferSource({
        codec: AUDIO_CODEC[options.format],
        bitrate: Math.round((options.audioBitrate ?? 192) * 1000),
      })
    : null
  if (audioSource) output.addAudioTrack(audioSource)
  await output.start()

  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建视频画布')

  let offset = 0
  let processed = 0
  for (const file of files) {
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
    const videoTrack = await input.getPrimaryVideoTrack()
    if (!videoTrack) continue
    const audioTrack = await input.getPrimaryAudioTrack()
    const duration = await videoTrack.computeDuration()
    const sink = new mb.CanvasSink(videoTrack, {
      width: size.width,
      height: size.height,
      fit: options.fit ?? 'contain',
    })
    for await (const frame of sink.canvases(0, duration)) {
      if (shouldCancel?.()) throw new VideoCancelledError()
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, size.width, size.height)
      ctx.drawImage(frame.canvas, 0, 0, size.width, size.height)
      const sample = new mb.VideoSample(canvas, {
        timestamp: offset + frame.timestamp,
        duration: frame.duration,
      })
      await videoSource.add(sample)
      sample.close()
      onProgress?.(
        Math.min(0.92, ((processed + frame.timestamp) / totalDuration) * 0.92),
      )
    }
    if (audioSource) {
      await addAudioTrack(mb, audioSource, audioTrack, duration)
    }
    offset += duration
    processed += duration
  }

  onProgress?.(0.97)
  await output.finalize()
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}

/** 视频转 GIF：按目标帧率抽帧，使用 gifenc 编码 */
export async function videoToGif(
  file: Blob,
  options: VideoGifOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const mb = await loadMedia()
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const duration = await videoTrack.computeDuration()
  const start = Math.max(0, Math.min(options.start, duration - 0.05))
  const end = Math.max(start + 0.05, Math.min(options.end, duration))
  const fps = Math.max(1, Math.min(30, options.fps))
  const width = Math.max(120, Math.min(960, Math.round(options.width)))
  const timestamps: number[] = []
  for (let time = start; time < end; time += 1 / fps) {
    timestamps.push(time)
    if (timestamps.length >= 600) break
  }
  if (!timestamps.length) throw new Error('没有可转换的帧')

  const sink = new mb.CanvasSink(videoTrack, { width })
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
  const gif = GIFEncoder()
  let written = 0
  let index = 0

  for await (const frame of sink.canvasesAtTimestamps(timestamps)) {
    if (shouldCancel?.()) throw new VideoCancelledError()
    index++
    if (frame) {
      const canvas = document.createElement('canvas')
      canvas.width = frame.canvas.width
      canvas.height = frame.canvas.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (ctx) {
        ctx.drawImage(frame.canvas, 0, 0)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const palette = quantize(imageData.data, 256)
        const paletteIndex = applyPalette(imageData.data, palette)
        gif.writeFrame(paletteIndex, canvas.width, canvas.height, {
          palette,
          delay: Math.round(1000 / fps),
          repeat: written === 0 ? (options.loop ? 0 : -1) : undefined,
        })
        written++
      }
    }
    onProgress?.(index / timestamps.length)
  }

  if (written === 0) throw new Error('没有可转换的帧')
  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}

/** 根据源文件扩展名选择可直接复制视频轨的输出容器 */
export function inferVideoFormat(file: File): VideoOutputFormat {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'webm' || ext === 'ogv') return 'webm'
  if (ext === 'mov') return 'mov'
  if (ext === 'mkv') return 'mkv'
  return 'mp4'
}

/** 从视频中提取完整音轨为 AudioBuffer（用于与原音频混合） */
async function extractOriginalAudio(
  mb: MbModule,
  input: InstanceType<MbModule['Input']>,
  duration: number,
): Promise<AudioBuffer | null> {
  const track = await input.getPrimaryAudioTrack()
  if (!track) return null
  const sink = new mb.AudioBufferSink(track)
  const chunks: { timestamp: number; buffer: AudioBuffer }[] = []
  for await (const wrapped of sink.buffers(0, duration)) {
    chunks.push({ timestamp: Math.max(0, wrapped.timestamp), buffer: wrapped.buffer })
  }
  if (!chunks.length) return null
  const rate = 48000
  const length = Math.max(1, Math.ceil(duration * rate))
  const ctx = new OfflineAudioContext(2, length, rate)
  for (const chunk of chunks) {
    const source = ctx.createBufferSource()
    source.buffer = chunk.buffer
    source.connect(ctx.destination)
    source.start(chunk.timestamp)
  }
  return await ctx.startRendering()
}

function clampGain(value: number): number {
  return Math.min(2, Math.max(0, Number.isFinite(value) ? value : 1))
}

/** 将原音频与新音频按时间轴混合为 48kHz 双声道 */
async function mixAudioForVideo(
  videoFile: File,
  audioFile: File,
  options: AddAudioOptions,
  duration: number,
): Promise<AudioBuffer> {
  const mb = await loadMedia()
  const input = new mb.Input({ source: new mb.BlobSource(videoFile), formats: mb.ALL_FORMATS })
  const original = options.mixOriginal
    ? await extractOriginalAudio(mb, input, duration)
    : null
  const added = await decodeAudioFile(audioFile)
  if (!added.length) throw new Error('音频文件为空')
  const rate = 48000
  const length = Math.max(1, Math.ceil(duration * rate))
  const ctx = new OfflineAudioContext(2, length, rate)
  const master = ctx.createGain()
  master.connect(ctx.destination)

  if (original) {
    const source = ctx.createBufferSource()
    source.buffer = original
    const gain = ctx.createGain()
    gain.gain.value = clampGain(options.originalVolume)
    source.connect(gain).connect(master)
    source.start(0)
  }

  const start = Math.max(0, Math.min(options.audioStart, duration))
  if (start >= duration) throw new Error('音频起始时间超出视频时长')
  const source = ctx.createBufferSource()
  source.buffer = added
  source.loop = options.loopAudio
  const gain = ctx.createGain()
  gain.gain.value = clampGain(options.audioVolume)
  source.connect(gain).connect(master)
  source.start(start)

  const rendered = await ctx.startRendering()
  // 混合后可能超过 0 dBFS，做一次硬限幅避免编码削波
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    const data = rendered.getChannelData(c)
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.max(-1, Math.min(1, data[i]))
    }
  }
  return rendered
}

/**
 * 给视频添加/混合音频：视频轨直接复制，仅重新编码音频，速度快且不损失画质。
 * 输出容器跟随源视频扩展名。
 */
export async function addAudioToVideo(
  videoFile: File,
  audioFile: File,
  options: AddAudioOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  const mb = await loadMedia()
  const formatKey = inferVideoFormat(videoFile)
  await registerAudioEncoder(formatKey)
  const input = new mb.Input({ source: new mb.BlobSource(videoFile), formats: mb.ALL_FORMATS })
  const videoTrack = await input.getPrimaryVideoTrack()
  if (!videoTrack) throw new Error('无法读取视频轨道')
  const duration = await videoTrack.computeDuration()
  onProgress?.(0.03)

  const mixed = await mixAudioForVideo(videoFile, audioFile, options, duration)
  if (shouldCancel?.()) throw new VideoCancelledError()
  onProgress?.(0.18)

  const format = createOutputFormat(mb, formatKey)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const conversion = await mb.Conversion.init({
    input,
    output,
    composable: true,
    audio: { discard: true },
  })
  if (!conversion.isValid) throw new Error('当前视频格式无法直接添加音频')

  const audioSource = new mb.AudioBufferSource({
    codec: AUDIO_CODEC[formatKey],
    bitrate: Math.round(options.audioBitrate * 1000),
  })
  output.addAudioTrack(audioSource)
  await output.start()
  conversion.onProgress = (value) => onProgress?.(0.18 + value * 0.78)
  await Promise.all([
    conversion.execute(),
    audioSource.add(mixed).then(() => audioSource.close()),
  ])
  if (shouldCancel?.()) throw new VideoCancelledError()
  await output.finalize()
  onProgress?.(1)
  if (!target.buffer) throw new Error('视频导出失败')
  return new Blob([target.buffer], { type: format.mimeType })
}
