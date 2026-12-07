/** 屏幕录制：getDisplayMedia + MediaRecorder，可选混入麦克风与系统声音 */
export type ScreenRecordQuality = 'low' | 'medium' | 'high'

export interface ScreenRecordOptions {
  mic: boolean
  systemAudio: boolean
  quality: ScreenRecordQuality
}

export interface ScreenRecording {
  blob: Blob
  mimeType: string
  extension: 'webm' | 'mp4'
  duration: number
}

export interface ScreenRecordingSession {
  stream: MediaStream
  micActive: boolean
  stop: () => Promise<ScreenRecording>
  /** 用户从浏览器共享栏结束共享时触发 */
  onEnded: (callback: () => void) => void
  dispose: () => void
}

const VIDEO_BITRATE: Record<ScreenRecordQuality, number> = {
  low: 2_500_000,
  medium: 5_000_000,
  high: 8_000_000,
}

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
]

export function isScreenRecordingSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  )
}

function pickMimeType(): string {
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

export async function startScreenRecording(
  options: ScreenRecordOptions,
): Promise<ScreenRecordingSession> {
  const display = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30 },
    audio: options.systemAudio,
  })

  let micStream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let micActive = false
  let recordStream = display
  const displayAudio = display.getAudioTracks()

  if ((options.mic || displayAudio.length) && typeof AudioContext !== 'undefined') {
    try {
      audioContext = new AudioContext()
      const destination = audioContext.createMediaStreamDestination()
      if (displayAudio.length) {
        audioContext
          .createMediaStreamSource(new MediaStream(displayAudio))
          .connect(destination)
      }
      if (options.mic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
          audioContext.createMediaStreamSource(micStream).connect(destination)
          micActive = true
        } catch {
          micActive = false
        }
      }
      const mixedTracks = destination.stream.getAudioTracks()
      if (mixedTracks.length) {
        recordStream = new MediaStream([...display.getVideoTracks(), ...mixedTracks])
      }
    } catch {
      await audioContext?.close().catch(() => undefined)
      audioContext = null
      recordStream = display
    }
  }

  const stopTracks = () => {
    display.getTracks().forEach((track) => {
      if (track.readyState === 'live') track.stop()
    })
    micStream?.getTracks().forEach((track) => {
      if (track.readyState === 'live') track.stop()
    })
  }

  const cleanup = () => {
    stopTracks()
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close().catch(() => undefined)
    }
    audioContext = null
  }

  const mimeType = pickMimeType()
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(recordStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: VIDEO_BITRATE[options.quality],
      audioBitsPerSecond: 128_000,
    })
  } catch (error) {
    cleanup()
    throw error
  }
  const chunks: BlobPart[] = []
  const startedAt = performance.now()
  let settled = false
  let endedCallback: (() => void) | null = null
  let resolveFinished: (value: ScreenRecording) => void = () => undefined
  let rejectFinished: (reason: unknown) => void = () => undefined
  const finished = new Promise<ScreenRecording>((resolve, reject) => {
    resolveFinished = resolve
    rejectFinished = reject
  })

  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }
  recorder.onstop = () => {
    if (settled) return
    settled = true
    const type = recorder.mimeType || mimeType || 'video/webm'
    const blob = new Blob(chunks, { type })
    resolveFinished({
      blob,
      mimeType: type,
      extension: type.includes('mp4') ? 'mp4' : 'webm',
      duration: Math.max(0, Math.round((performance.now() - startedAt) / 100) / 10),
    })
    cleanup()
  }
  recorder.onerror = (event) => {
    if (settled) return
    settled = true
    rejectFinished(new Error(event instanceof ErrorEvent ? event.message : '录制失败'))
    cleanup()
  }

  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop()
    stopTracks()
    return finished
  }

  const dispose = () => {
    if (!settled) {
      settled = true
      if (recorder.state !== 'inactive') recorder.stop()
    }
    cleanup()
  }

  const videoTrack = display.getVideoTracks()[0]
  videoTrack?.addEventListener('ended', () => {
    endedCallback?.()
    if (recorder.state !== 'inactive') recorder.stop()
  })

  try {
    recorder.start(1000)
  } catch (error) {
    settled = true
    cleanup()
    throw error
  }

  return {
    stream: recordStream,
    micActive,
    stop,
    onEnded: (callback) => {
      endedCallback = callback
    },
    dispose,
  }
}
