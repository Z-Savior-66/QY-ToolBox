/** 无损剪切与合并：直接复制编码包，不重新编码 */
import type { InputAudioTrack, InputVideoTrack } from 'mediabunny'

type MbModule = typeof import('mediabunny')

async function loadMedia(): Promise<MbModule> {
  return import('mediabunny')
}

type Container = 'mp4' | 'webm' | 'mkv'

function detectContainer(file: Blob): Container {
  const name = file instanceof File ? file.name.toLowerCase() : ''
  const type = file.type.toLowerCase()
  if (name.endsWith('.webm') || type.includes('webm')) return 'webm'
  if (name.endsWith('.mkv') || type.includes('matroska')) return 'mkv'
  if (name.endsWith('.mov') || type.includes('quicktime')) return 'mp4'
  return 'mp4'
}

function createOutputFormat(mb: MbModule, container: Container) {
  if (container === 'webm') return new mb.WebMOutputFormat()
  if (container === 'mkv') return new mb.MkvOutputFormat()
  return new mb.Mp4OutputFormat()
}

export interface LosslessTrimResult {
  blob: Blob
  /** 实际写入容器的 MIME */
  mime: string
}

/**
 * 关键帧对齐的无损剪切。剪切点会被扩展到最近的关键帧，
 * 因此成片可能比所选区间略长或略短。
 */
export async function losslessTrim(
  file: Blob,
  trim: { start: number; end: number },
  onProgress?: (progress: number) => void,
): Promise<LosslessTrimResult> {
  const mb = await loadMedia()
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  const video = await input.getPrimaryVideoTrack()
  if (!video) throw new Error('无法读取视频轨道')
  const duration = await video.computeDuration()
  const start = Math.max(0, Math.min(trim.start, duration))
  const end = Math.max(start, Math.min(trim.end, duration))
  if (end - start <= 0) throw new Error('剪切区间为空')

  const container = detectContainer(file)
  const format = createOutputFormat(mb, container)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })

  const conversion = await mb.Conversion.init({
    input,
    output,
    trim: { start, end },
    copy: { mode: 'forced', boundaryPolicy: 'expand' },
  })
  if (!conversion.isValid) {
    throw new Error('该视频的编码无法无损装入目标容器，请改用 MKV 或重新编码')
  }
  if (onProgress) conversion.onProgress = (progress) => onProgress(progress)
  await conversion.execute()
  if (!target.buffer) throw new Error('无损剪切失败')
  return { blob: new Blob([target.buffer], { type: format.mimeType }), mime: format.mimeType }
}

export interface LosslessMergeOptions {
  onProgress?: (progress: number) => void
  shouldCancel?: () => boolean
}

function sameVideo(a: InputVideoTrack, b: InputVideoTrack): boolean {
  return a.codec === b.codec && a.displayWidth === b.displayWidth && a.displayHeight === b.displayHeight
}

function sameAudio(a: InputAudioTrack, b: InputAudioTrack): boolean {
  return a.codec === b.codec && a.sampleRate === b.sampleRate && a.numberOfChannels === b.numberOfChannels
}

/**
 * 无损合并。所有片段的视频/音频编码参数必须一致，否则拒绝合并，
 * 避免静默重编码导致画质损失。
 */
export async function losslessMerge(
  files: Blob[],
  options: LosslessMergeOptions = {},
): Promise<LosslessTrimResult> {
  if (files.length < 2) throw new Error('至少需要两个视频')
  const mb = await loadMedia()
  const first = new mb.Input({ source: new mb.BlobSource(files[0]), formats: mb.ALL_FORMATS })
  const firstVideo = await first.getPrimaryVideoTrack()
  if (!firstVideo?.codec) throw new Error('无法读取视频轨道')
  const firstAudio = await first.getPrimaryAudioTrack()
  const container = detectContainer(files[0])
  const format = createOutputFormat(mb, container)
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format, target })
  const videoSource = new mb.EncodedVideoPacketSource(firstVideo.codec)
  const audioSource = firstAudio?.codec ? new mb.EncodedAudioPacketSource(firstAudio.codec) : null

  output.addVideoTrack(videoSource)
  if (audioSource) output.addAudioTrack(audioSource)
  await output.start()

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0) || 1
  let completedBytes = 0
  let offset = 0

  for (const [index, file] of files.entries()) {
    if (options.shouldCancel?.()) {
      await output.cancel()
      throw new Error('CANCELLED')
    }
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
    const video = await input.getPrimaryVideoTrack()
    const audio = await input.getPrimaryAudioTrack()
    if (!video || !sameVideo(firstVideo, video)) {
      await output.cancel()
      throw new Error('片段的分辨率或视频编码不一致，无法无损合并')
    }
    if (Boolean(firstAudio) !== Boolean(audio) || (firstAudio && audio && !sameAudio(firstAudio, audio))) {
      await output.cancel()
      throw new Error('片段的音频编码不一致，无法无损合并')
    }

    const videoConfig = await video.getDecoderConfig()
    const videoSink = new mb.EncodedPacketSink(video)
    let firstVideoPacket = true
    for await (const packet of videoSink.packets()) {
      if (options.shouldCancel?.()) {
        await output.cancel()
        throw new Error('CANCELLED')
      }
      if (firstVideoPacket && packet.type !== 'key') {
        await output.cancel()
        throw new Error('片段开头不是关键帧，无法无损合并')
      }
      const shifted = packet.clone({ timestamp: packet.timestamp + offset })
      await videoSource.add(
        shifted,
        firstVideoPacket && videoConfig ? { decoderConfig: videoConfig } : undefined,
      )
      firstVideoPacket = false
    }

    if (audio && audioSource) {
      const audioConfig = await audio.getDecoderConfig()
      const audioSink = new mb.EncodedPacketSink(audio)
      let firstAudioPacket = true
      for await (const packet of audioSink.packets()) {
        if (options.shouldCancel?.()) {
          await output.cancel()
          throw new Error('CANCELLED')
        }
        const shifted = packet.clone({ timestamp: packet.timestamp + offset })
        await audioSource.add(
          shifted,
          firstAudioPacket && audioConfig ? { decoderConfig: audioConfig } : undefined,
        )
        firstAudioPacket = false
      }
    }

    offset += await input.computeDuration()
    completedBytes += file.size
    options.onProgress?.(
      Math.min(0.99, (completedBytes / totalBytes) * 0.9 + ((index + 1) / files.length) * 0.09),
    )
  }

  await output.finalize()
  if (!target.buffer) throw new Error('无损合并失败')
  return { blob: new Blob([target.buffer], { type: format.mimeType }), mime: format.mimeType }
}
