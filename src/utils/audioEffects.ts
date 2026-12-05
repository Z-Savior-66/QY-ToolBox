/** 音频效果处理（变速变调、降噪） */
import { getAudioContext } from './audio'

/**
 * 变速变调：先按比例变调（保持时长），再重采样改变速度。
 * 速度 s、音高倍数 p 时，预变调比例为 p / s，重采样后最终音高为 p、时长为 1/s。
 */
export async function processSpeedPitch(
  buffer: AudioBuffer,
  speed: number,
  semitones: number,
): Promise<AudioBuffer> {
  const pitchFactor = Math.pow(2, semitones / 12)
  const shiftRatio = pitchFactor / speed
  const ctx = getAudioContext()

  let current = buffer
  if (Math.abs(shiftRatio - 1) > 0.001) {
    const { default: vocoder } = await import('@audio/shift-pvoc')
    const channels: Float32Array[] = []
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      channels.push(buffer.getChannelData(c))
    }
    const options = { ratio: shiftRatio, sampleRate: buffer.sampleRate }
    const shifted: Float32Array | Float32Array[] =
      channels.length === 1 ? vocoder(channels[0], options) : vocoder(channels, options)
    const list = Array.isArray(shifted) ? shifted : [shifted]
    const shiftedBuffer = ctx.createBuffer(list.length, list[0].length, buffer.sampleRate)
    list.forEach((data, c) => shiftedBuffer.copyToChannel(data, c))
    current = shiftedBuffer
  }

  if (Math.abs(speed - 1) > 0.001) {
    const length = Math.max(1, Math.ceil(current.length / speed))
    const offline = new OfflineAudioContext(
      current.numberOfChannels,
      length,
      current.sampleRate,
    )
    const source = offline.createBufferSource()
    source.buffer = current
    source.playbackRate.value = speed
    source.connect(offline.destination)
    source.start()
    current = await offline.startRendering()
  }

  return current
}

/** 智能降噪：按强度混合原始与降噪结果（0 = 原样，100 = 完整降噪） */
export async function processDenoise(
  buffer: AudioBuffer,
  strength: number,
): Promise<AudioBuffer> {
  if (strength <= 0) return buffer
  const { denoise } = await import('@audio/denoise')
  const ctx = getAudioContext()
  const mix = Math.min(1, Math.max(0, strength / 100))
  const result = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const input = buffer.getChannelData(c)
    const cleaned = denoise(input.slice(), { fs: buffer.sampleRate }) as Float32Array
    const target = result.getChannelData(c)
    for (let i = 0; i < target.length; i++) {
      target[i] = input[i] * (1 - mix) + cleaned[i] * mix
    }
  }
  return result
}
