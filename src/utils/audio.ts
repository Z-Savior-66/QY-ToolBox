/** 音频解码与编码工具（全部在本地完成） */

let audioContext: AudioContext | null = null

/** 获取共享的 AudioContext */
export function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext()
  }
  return audioContext
}

/** 解码音频文件为 AudioBuffer */
export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer()
  return await getAudioContext().decodeAudioData(arrayBuffer)
}

/** 将音频从尾到头倒序，返回新的 AudioBuffer */
export function reverseAudioBuffer(buffer: AudioBuffer): AudioBuffer {
  const output = getAudioContext().createBuffer(
    buffer.numberOfChannels,
    buffer.length,
    buffer.sampleRate,
  )
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const source = buffer.getChannelData(c)
    const target = output.getChannelData(c)
    for (let i = 0; i < source.length; i++) {
      target[i] = source[source.length - 1 - i]
    }
  }
  return output
}

/** 按线性增益调整音量 */
export function applyGain(buffer: AudioBuffer, gain: number): void {
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.max(-1, Math.min(1, data[i] * gain))
    }
  }
}

/**
 * 合并多个音频缓冲区（按顺序拼接，声道数取最大值）。
 * crossfadeSeconds > 0 时，相邻音频使用等功率交叉淡化。
 */
export function mergeAudioBuffers(buffers: AudioBuffer[], crossfadeSeconds = 0): AudioBuffer {
  if (!buffers.length) throw new Error('没有可合并的音频')
  const sampleRate = buffers[0].sampleRate
  const channels = Math.max(1, ...buffers.map((b) => b.numberOfChannels))
  const fadeSamples = Math.max(0, Math.round(crossfadeSeconds * sampleRate))
  const overlaps = buffers.slice(0, -1).map((buffer, index) => {
    const next = buffers[index + 1]
    return Math.min(fadeSamples, Math.floor(buffer.length / 2), Math.floor(next.length / 2))
  })
  const length = Math.max(
    1,
    buffers.reduce((sum, b) => sum + b.length, 0) -
      overlaps.reduce((sum, overlap) => sum + overlap, 0),
  )
  const result = getAudioContext().createBuffer(channels, length, sampleRate)

  const starts: number[] = []
  let offset = 0
  for (let i = 0; i < buffers.length; i++) {
    starts.push(offset)
    const buffer = buffers[i]
    for (let c = 0; c < channels; c++) {
      const source = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
      result.copyToChannel(source, c, offset)
    }
    offset += buffer.length - (overlaps[i] ?? 0)
  }

  // 交叉区重新按等功率曲线混合
  for (let i = 0; i < overlaps.length; i++) {
    const overlap = overlaps[i]
    if (overlap <= 0) continue
    const left = buffers[i]
    const right = buffers[i + 1]
    const start = starts[i] + left.length - overlap
    for (let c = 0; c < channels; c++) {
      const leftData = left.getChannelData(Math.min(c, left.numberOfChannels - 1))
      const rightData = right.getChannelData(Math.min(c, right.numberOfChannels - 1))
      const output = result.getChannelData(c)
      for (let k = 0; k < overlap; k++) {
        const t = (k + 0.5) / overlap
        const leftGain = Math.cos((t * Math.PI) / 2)
        const rightGain = Math.sin((t * Math.PI) / 2)
        output[start + k] =
          leftData[left.length - overlap + k] * leftGain + rightData[k] * rightGain
      }
    }
  }

  return result
}

/** AudioBuffer → WAV（PCM 16-bit） */
export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const length = buffer.length
  const bytesPerSample = 2
  const blockAlign = channels * bytesPerSample
  const dataSize = length * blockAlign
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  const channelData: Float32Array[] = []
  for (let c = 0; c < channels; c++) channelData.push(buffer.getChannelData(c))

  let offset = 44
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, channelData[c][i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

/** 秒 → mm:ss.d */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0'
  const totalTenths = Math.round(seconds * 10)
  const minutes = Math.floor(totalTenths / 600)
  const secs = Math.floor((totalTenths % 600) / 10)
  const tenths = totalTenths % 10
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}

/** 绘制波形（首声道），可高亮选中的时间区间 */
export function drawWaveform(
  canvas: HTMLCanvasElement,
  buffer: AudioBuffer,
  selection?: { start: number; end: number },
): void {
  const cssWidth = canvas.clientWidth || 600
  const cssHeight = canvas.clientHeight || 96
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.max(1, Math.round(cssWidth * dpr))
  canvas.height = Math.max(1, Math.round(cssHeight * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, cssWidth, cssHeight)

  const data = buffer.getChannelData(0)
  const samplesPerPixel = Math.max(1, Math.floor(data.length / cssWidth))
  const mid = cssHeight / 2
  const amp = cssHeight / 2 - 2

  if (selection && buffer.duration > 0) {
    const x1 = (Math.max(0, selection.start) / buffer.duration) * cssWidth
    const x2 = (Math.min(buffer.duration, selection.end) / buffer.duration) * cssWidth
    ctx.fillStyle = 'rgba(99, 102, 241, 0.14)'
    ctx.fillRect(x1, 0, Math.max(0, x2 - x1), cssHeight)
    ctx.fillStyle = 'rgba(99, 102, 241, 0.9)'
    ctx.fillRect(x1, 0, 1, cssHeight)
    ctx.fillRect(Math.max(0, x2 - 1), 0, 1, cssHeight)
  }

  ctx.fillStyle = '#818cf8'
  for (let x = 0; x < cssWidth; x++) {
    const start = x * samplesPerPixel
    if (start >= data.length) break
    const end = Math.min(data.length, start + samplesPerPixel)
    let min = 1
    let max = -1
    for (let i = start; i < end; i++) {
      const v = data[i]
      if (v < min) min = v
      if (v > max) max = v
    }
    const y1 = mid + min * amp
    const y2 = mid + max * amp
    ctx.fillRect(x, Math.min(y1, y2), 1, Math.max(1, Math.abs(y2 - y1)))
  }
}
