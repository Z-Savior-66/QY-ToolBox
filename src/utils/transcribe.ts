import { reactive } from 'vue'
import { decodeAudioFile } from './audio'
import type {
  TranscribeChunk,
  TranscribeWorkerRequest,
  TranscribeWorkerResponse,
} from '@/types/transcribe'

export type TranscribeStatus =
  | 'idle'
  | 'downloading'
  | 'loading'
  | 'transcribing'
  | 'ready'
  | 'error'

/** 语音转写全局状态，供界面展示模型加载进度 */
export const transcribeState = reactive({
  status: 'idle' as TranscribeStatus,
  fraction: 0,
  error: '',
})

export interface TranscribeResult {
  text: string
  chunks: TranscribeChunk[]
  duration: number
}

let worker: Worker | null = null
let seq = 1

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/transcribe.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onerror = (event) => {
      transcribeState.status = 'error'
      transcribeState.error = event.message || '语音转写运行失败'
    }
  }
  return worker
}

/** 混为单声道并线性重采样到 16kHz，符合 Whisper 输入要求 */
function toMono16k(buffer: AudioBuffer): Float32Array {
  const mono = new Float32Array(buffer.length)
  const channels = buffer.numberOfChannels
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel)
    for (let index = 0; index < data.length; index++) mono[index] += data[index]
  }
  if (channels > 1) {
    for (let index = 0; index < mono.length; index++) mono[index] /= channels
  }
  if (buffer.sampleRate === 16000) return mono
  const targetLength = Math.max(1, Math.round((buffer.length * 16000) / buffer.sampleRate))
  const output = new Float32Array(targetLength)
  for (let index = 0; index < targetLength; index++) {
    const position = (index * buffer.sampleRate) / 16000
    const i0 = Math.floor(position)
    const i1 = Math.min(mono.length - 1, i0 + 1)
    const fraction = position - i0
    output[index] = mono[i0] * (1 - fraction) + mono[i1] * fraction
  }
  return output
}

export async function transcribeAudio(
  file: File,
  options: { language: 'auto' | 'zh' | 'en'; timestamps: boolean },
): Promise<TranscribeResult> {
  const buffer = await decodeAudioFile(file)
  const audio = toMono16k(buffer)
  const id = seq++
  transcribeState.error = ''
  transcribeState.fraction = 0
  transcribeState.status = 'loading'

  return new Promise<TranscribeResult>((resolve, reject) => {
    const target = getWorker()
    const cleanup = () => target.removeEventListener('message', onMessage)
    const onMessage = (event: MessageEvent<TranscribeWorkerResponse>) => {
      const message = event.data
      if (message.id !== id) return
      if (message.type === 'progress') {
        transcribeState.fraction = message.fraction
        transcribeState.status =
          message.stage === 'download'
            ? 'downloading'
            : message.stage === 'load'
              ? 'loading'
              : 'transcribing'
        return
      }
      cleanup()
      if (message.type === 'error') {
        transcribeState.status = 'error'
        transcribeState.error = message.message
        reject(new Error(message.message))
        return
      }
      transcribeState.status = 'ready'
      transcribeState.fraction = 1
      resolve({ text: message.text, chunks: message.chunks, duration: buffer.duration })
    }
    target.addEventListener('message', onMessage)
    const payload: TranscribeWorkerRequest = {
      type: 'run',
      id,
      audio,
      language: options.language,
      timestamps: options.timestamps,
    }
    try {
      target.postMessage(payload, [audio.buffer])
    } catch (error) {
      cleanup()
      transcribeState.status = 'error'
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
