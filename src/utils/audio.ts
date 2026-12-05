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
