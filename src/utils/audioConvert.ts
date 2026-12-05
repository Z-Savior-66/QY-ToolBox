/** 音频格式转换（基于 Mediabunny，输出覆盖常用格式） */
import type { AudioCodec } from 'mediabunny'

export type AudioOutputFormat = 'mp3' | 'm4a' | 'ogg' | 'flac' | 'wav'

export interface AudioConvertOptions {
  format: AudioOutputFormat
  /** 比特率（kbps，仅对有损格式生效） */
  bitrate: number
  /** 目标采样率（为空保持原始；OGG Opus 固定 48kHz） */
  sampleRate?: number
  /** 目标声道数（为空保持原始） */
  numberOfChannels?: number
  /** 可选裁剪区间（秒） */
  trim?: { start: number; end: number }
}

export const AUDIO_FORMAT_META: Record<
  AudioOutputFormat,
  { extension: string; mime: string; codec: AudioCodec }
> = {
  mp3: { extension: 'mp3', mime: 'audio/mpeg', codec: 'mp3' },
  m4a: { extension: 'm4a', mime: 'audio/mp4', codec: 'aac' },
  ogg: { extension: 'ogg', mime: 'audio/ogg', codec: 'opus' },
  flac: { extension: 'flac', mime: 'audio/flac', codec: 'flac' },
  wav: { extension: 'wav', mime: 'audio/wav', codec: 'pcm-s16' },
}

/** 有损格式需要比特率 */
export function isLossyFormat(format: AudioOutputFormat): boolean {
  return format === 'mp3' || format === 'm4a' || format === 'ogg'
}

export async function convertAudio(
  file: Blob,
  options: AudioConvertOptions,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const {
    Input,
    ALL_FORMATS,
    BlobSource,
    Output,
    BufferTarget,
    Conversion,
    Mp3OutputFormat,
    Mp4OutputFormat,
    OggOutputFormat,
    FlacOutputFormat,
    WavOutputFormat,
  } = await import('mediabunny')

  // 按输出格式注册所需编码器（动态加载）
  if (options.format === 'mp3') {
    const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder')
    registerMp3Encoder()
  } else if (options.format === 'm4a') {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
  } else if (options.format === 'flac') {
    const { registerFlacEncoder } = await import('@mediabunny/flac-encoder')
    registerFlacEncoder()
  }

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const format =
    options.format === 'mp3'
      ? new Mp3OutputFormat()
      : options.format === 'm4a'
        ? new Mp4OutputFormat()
        : options.format === 'ogg'
          ? new OggOutputFormat()
          : options.format === 'flac'
            ? new FlacOutputFormat()
            : new WavOutputFormat()

  const target = new BufferTarget()
  const output = new Output({ format, target })
  const conversion = await Conversion.init({
    input,
    output,
    audio: {
      codec: AUDIO_FORMAT_META[options.format].codec,
      ...(isLossyFormat(options.format)
        ? { bitrate: Math.round(options.bitrate * 1000) }
        : {}),
      ...(options.format === 'ogg'
        ? { sampleRate: 48000 }
        : options.sampleRate
          ? { sampleRate: options.sampleRate }
          : {}),
      ...(options.numberOfChannels ? { numberOfChannels: options.numberOfChannels } : {}),
    },
    ...(options.trim ? { trim: { start: options.trim.start, end: options.trim.end } } : {}),
  })
  if (onProgress) conversion.onProgress = (progress) => onProgress(progress)
  if (!conversion.isValid) throw new Error('该音频格式无法转换')
  await conversion.execute()

  const buffer = target.buffer
  if (!buffer) throw new Error('转换失败')
  return new Blob([buffer], { type: AUDIO_FORMAT_META[options.format].mime })
}
