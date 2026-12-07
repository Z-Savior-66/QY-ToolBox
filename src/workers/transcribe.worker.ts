// 模型：Whisper base（MIT，OpenAI）量化 ONNX，通过 transformers.js 在本地转写
import type {
  TranscribeChunk,
  TranscribeWorkerRequest,
  TranscribeWorkerResponse,
} from '@/types/transcribe'

const scope = self as unknown as {
  postMessage: (message: TranscribeWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<TranscribeWorkerRequest>) => void) | null
  location: Location
}

const appBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`
const origin = scope.location.origin
const modelRoot = new URL(`${appBase}models/`, origin).href
const ortBase = new URL(`${appBase}ort-transformers/`, origin).href

type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ text?: string; chunks?: { timestamp: [number, number]; text: string }[] }>

let transcriberPromise: Promise<Transcriber> | null = null

function postProgress(
  id: number,
  stage: 'download' | 'load' | 'transcribe',
  fraction: number,
) {
  scope.postMessage({ type: 'progress', id, stage, fraction })
}

async function getTranscriber(id: number): Promise<Transcriber> {
  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      postProgress(id, 'load', 0)
      const { env, pipeline } = await import('@huggingface/transformers')
      env.allowLocalModels = true
      env.allowRemoteModels = true
      env.localModelPath = modelRoot
      const ortEnv = env.backends.onnx as {
        wasm?: {
          wasmPaths?: { mjs?: string; wasm?: string }
          numThreads?: number
        }
      }
      if (ortEnv.wasm) {
        ortEnv.wasm.wasmPaths = {
          mjs: new URL('ort-wasm-simd-threaded.jsep.mjs', ortBase).href,
          wasm: new URL('ort-wasm-simd-threaded.jsep.wasm', ortBase).href,
        }
        ortEnv.wasm.numThreads = 1
      }
      let activeFile = ''
      const created = await pipeline('automatic-speech-recognition', 'whisper-base', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (progress: {
          status?: string
          file?: string
          progress?: number
        }) => {
          if (progress.status === 'progress' && progress.file) {
            if (activeFile !== progress.file) {
              activeFile = progress.file
            }
            postProgress(id, 'download', Math.min(0.99, progress.progress ?? 0) / 100)
          } else if (progress.status === 'done') {
            postProgress(id, 'load', 0)
          }
        },
      })
      return created as unknown as Transcriber
    })().catch((error) => {
      transcriberPromise = null
      throw error
    })
  }
  return transcriberPromise
}

async function run(message: TranscribeWorkerRequest) {
  const { id, audio, language, timestamps } = message
  const transcriber = await getTranscriber(id)
  postProgress(id, 'load', 1)
  postProgress(id, 'transcribe', 0)
  const output = await transcriber(audio, {
    ...(language === 'auto' ? {} : { language }),
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    ...(timestamps ? { return_timestamps: true } : {}),
  })
  const chunks: TranscribeChunk[] = (output.chunks ?? []).map((chunk) => ({
    start: chunk.timestamp?.[0] ?? 0,
    end: chunk.timestamp?.[1] ?? null,
    text: chunk.text ?? '',
  }))
  scope.postMessage({
    type: 'done',
    id,
    text: (output.text ?? '').trim(),
    chunks,
  })
}

scope.onmessage = (event) => {
  const message = event.data
  void run(message).catch((error) => {
    scope.postMessage({
      type: 'error',
      id: message.id,
      message: error instanceof Error ? error.message : String(error),
    })
  })
}
