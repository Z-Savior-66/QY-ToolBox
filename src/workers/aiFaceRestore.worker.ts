// 模型：GFPGAN v1.4（Apache-2.0）与 YuNet（MIT），来自 Hugging Face cgb/photo-restore-onnx
import type * as OrtNamespace from 'onnxruntime-web/webgpu'
import type { AiFaceDetection, AiWorkerRequest, AiWorkerResponse } from '@/types/ai'

const scope = self as unknown as {
  postMessage: (message: AiWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<AiWorkerRequest>) => void) | null
  location: Location
  navigator: Navigator
}

const DET_SIZE = 640
const FACE_SIZE = 512
const DET_STRIDES = [8, 16, 32]
const SCORE_THRESHOLD = 0.55
const NMS_IOU = 0.35

const MODELS = {
  yunet: { name: 'yunet_2023mar.onnx', size: 232589 },
  gfpgan: { name: 'gfpgan_v1.4_fp16.onnx', size: 170298336 },
} as const

type ModelKey = keyof typeof MODELS

const REMOTE_BASES = [
  'https://hf-mirror.com/cgb/photo-restore-onnx/resolve/main/',
  'https://huggingface.co/cgb/photo-restore-onnx/resolve/main/',
]

const appBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`
const modelBase = new URL(`${appBase}models/`, scope.location.origin).href
const configuredModelBase = (import.meta.env.VITE_AI_MODEL_BASE_URL as string | undefined)?.trim()
const ortBase = new URL(`${appBase}ort/`, scope.location.origin).href
const cacheKeyBase = `${scope.location.origin}/__qingyan_ai_models__/`

let ortPromise: Promise<typeof OrtNamespace> | null = null
let yunetSession: OrtNamespace.InferenceSession | null = null
let gfpganSession: OrtNamespace.InferenceSession | null = null
let provider: 'webgpu' | 'wasm' = 'wasm'
let detInput: Float32Array | null = null

function postProgress(
  id: number,
  stage: 'download' | 'load',
  model: ModelKey,
  fraction: number,
  loaded?: number,
  total?: number,
) {
  scope.postMessage({
    type: 'progress',
    id,
    stage,
    model,
    fraction,
    loaded,
    total,
  })
}

async function getOrt(): Promise<typeof OrtNamespace> {
  if (!ortPromise) {
    ortPromise = (async () => {
      const url = new URL('ort.webgpu.min.mjs', ortBase).href
      const ort = (await import(/* @vite-ignore */ url)) as typeof OrtNamespace
      ort.env.wasm.wasmPaths = {
        mjs: new URL('ort-wasm-simd-threaded.jsep.mjs', ortBase).href,
        wasm: new URL('ort-wasm-simd-threaded.jsep.wasm', ortBase).href,
      }
      // 未开启跨源隔离时只能单线程运行
      ort.env.wasm.numThreads = 1
      ort.env.logLevel = 'error'
      return ort
    })()
  }
  return ortPromise
}

async function openModelCache(): Promise<Cache | null> {
  try {
    return await caches.open('qingyan-ai-models')
  } catch {
    return null
  }
}

async function fetchModel(
  key: ModelKey,
  id: number,
  signal: AbortSignal | undefined,
): Promise<ArrayBuffer> {
  const model = MODELS[key]
  const cache = await openModelCache()
  const cacheKey = `${cacheKeyBase}${model.name}`
  if (cache) {
    try {
      const cached = await cache.match(cacheKey)
      if (cached) {
        postProgress(id, 'load', key, 1)
        return await cached.arrayBuffer()
      }
    } catch {
      // 缓存读取失败时继续走网络
    }
  }

  const urls = [
    ...(configuredModelBase
      ? [`${configuredModelBase.replace(/\/?$/, '/')}${model.name}`]
      : []),
    `${modelBase}${model.name}`,
    ...REMOTE_BASES.map((base) => `${base}${model.name}?download=true`),
  ]

  for (const url of urls) {
    try {
      const response = await fetch(url, { signal })
      if (!response.ok) continue
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('text/html')) continue
      const total = Number(response.headers.get('content-length')) || model.size
      const reader = response.body?.getReader()
      if (!reader) {
        const buffer = await response.arrayBuffer()
        if (buffer.byteLength < model.size * 0.9) continue
        postProgress(id, 'load', key, 1)
        return buffer
      }

      const chunks: Uint8Array[] = []
      let loaded = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        loaded += value.length
        postProgress(id, 'download', key, Math.min(0.99, loaded / total), loaded, total)
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'application/octet-stream' })
      const buffer = await blob.arrayBuffer()
      if (buffer.byteLength < model.size * 0.9) continue
      postProgress(id, 'load', key, 1)

      if (cache) {
        try {
          await cache.put(cacheKey, new Response(blob))
        } catch {
          // 配额不足时忽略缓存失败
        }
      }
      return buffer
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      // 尝试下一个来源
    }
  }

  throw new Error('AI 模型下载失败，请检查网络或 public/models 目录')
}

async function createSession(buffer: ArrayBuffer): Promise<OrtNamespace.InferenceSession> {
  const ort = await getOrt()
  const hasGpu = Boolean((scope.navigator as Navigator & { gpu?: unknown }).gpu)
  if (hasGpu) {
    try {
      const session = await ort.InferenceSession.create(new Uint8Array(buffer), {
        executionProviders: ['webgpu'],
      })
      provider = 'webgpu'
      return session
    } catch {
      // WebGPU 不可用时回退到 WASM
    }
  }
  provider = 'wasm'
  return ort.InferenceSession.create(new Uint8Array(buffer), {
    executionProviders: ['wasm'],
  })
}

async function init(id: number) {
  if (!yunetSession) {
    const buffer = await fetchModel('yunet', id, undefined)
    postProgress(id, 'load', 'yunet', 1)
    yunetSession = await createSession(buffer)
  }
  if (!gfpganSession) {
    const buffer = await fetchModel('gfpgan', id, undefined)
    postProgress(id, 'load', 'gfpgan', 1)
    gfpganSession = await createSession(buffer)
  }
  scope.postMessage({ type: 'init-done', id, provider })
}

function iou(a: AiFaceDetection, b: AiFaceDetection): number {
  const ix = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1))
  const iy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
  const inter = ix * iy
  if (inter <= 0) return 0
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1)
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1)
  return inter / (areaA + areaB - inter)
}

async function detect(id: number, data: Uint8ClampedArray, width: number, height: number) {
  if (!yunetSession) throw new Error('人脸检测模型尚未加载')
  if (width !== DET_SIZE || height !== DET_SIZE) {
    throw new Error('人脸检测输入尺寸不正确')
  }
  const ort = await getOrt()
  if (!detInput) detInput = new Float32Array(3 * DET_SIZE * DET_SIZE)
  const plane = DET_SIZE * DET_SIZE
  for (let p = 0; p < plane; p++) {
    const i = p * 4
    detInput[p] = data[i + 2]
    detInput[plane + p] = data[i + 1]
    detInput[plane * 2 + p] = data[i]
  }

  const input = new ort.Tensor('float32', detInput, [1, 3, DET_SIZE, DET_SIZE])
  const outputs = await yunetSession.run({ [yunetSession.inputNames[0]]: input })
  const faces: AiFaceDetection[] = []

  for (const stride of DET_STRIDES) {
    const cls = outputs[`cls_${stride}`]?.data as Float32Array | undefined
    const obj = outputs[`obj_${stride}`]?.data as Float32Array | undefined
    const bbox = outputs[`bbox_${stride}`]?.data as Float32Array | undefined
    const kps = outputs[`kps_${stride}`]?.data as Float32Array | undefined
    if (!cls || !obj || !bbox || !kps) continue

    const feat = DET_SIZE / stride
    const cells = feat * feat
    for (let idx = 0; idx < cells; idx++) {
      const score = Math.sqrt(
        Math.max(0, Math.min(1, cls[idx])) * Math.max(0, Math.min(1, obj[idx])),
      )
      if (score < SCORE_THRESHOLD) continue

      const col = idx % feat
      const row = Math.floor(idx / feat)
      const cx = (col + bbox[idx * 4]) * stride
      const cy = (row + bbox[idx * 4 + 1]) * stride
      const w = Math.exp(bbox[idx * 4 + 2]) * stride
      const h = Math.exp(bbox[idx * 4 + 3]) * stride
      const x1 = Math.max(0, cx - w / 2)
      const y1 = Math.max(0, cy - h / 2)
      const x2 = Math.min(DET_SIZE, cx + w / 2)
      const y2 = Math.min(DET_SIZE, cy + h / 2)
      if (x2 <= x1 || y2 <= y1) continue

      const landmarks: [number, number][] = []
      for (let p = 0; p < 5; p++) {
        landmarks.push([
          (kps[idx * 10 + p * 2] + col) * stride,
          (kps[idx * 10 + p * 2 + 1] + row) * stride,
        ])
      }
      faces.push({ score, x1, y1, x2, y2, landmarks })
    }
  }

  faces.sort((a, b) => b.score - a.score)
  const kept: AiFaceDetection[] = []
  for (const face of faces) {
    if (kept.some((other) => iou(face, other) > NMS_IOU)) continue
    kept.push(face)
    if (kept.length >= 20) break
  }

  scope.postMessage({ type: 'detect-done', id, faces: kept })
}

async function restore(id: number, data: Uint8ClampedArray, width: number, height: number) {
  if (!gfpganSession) throw new Error('AI 人脸修复模型尚未加载')
  if (width !== FACE_SIZE || height !== FACE_SIZE) {
    throw new Error('AI 人脸输入尺寸不正确')
  }
  const ort = await getOrt()
  const plane = FACE_SIZE * FACE_SIZE
  const input = new Float32Array(plane * 3)
  for (let p = 0; p < plane; p++) {
    const i = p * 4
    input[p] = (data[i] / 255) * 2 - 1
    input[plane + p] = (data[i + 1] / 255) * 2 - 1
    input[plane * 2 + p] = (data[i + 2] / 255) * 2 - 1
  }

  const tensor = new ort.Tensor('float32', input, [1, 3, FACE_SIZE, FACE_SIZE])
  const outputs = await gfpganSession.run({ [gfpganSession.inputNames[0]]: tensor })
  const output = outputs[gfpganSession.outputNames[0]]?.data as Float32Array | undefined
  if (!output) throw new Error('AI 人脸修复未返回结果')

  const rgba = new Uint8ClampedArray(plane * 4)
  for (let p = 0; p < plane; p++) {
    const i = p * 4
    rgba[i] = (output[p] + 1) * 127.5
    rgba[i + 1] = (output[plane + p] + 1) * 127.5
    rgba[i + 2] = (output[plane * 2 + p] + 1) * 127.5
    rgba[i + 3] = 255
  }

  scope.postMessage({ type: 'restore-done', id, data: rgba }, [rgba.buffer])
}

async function handle(message: AiWorkerRequest) {
  switch (message.type) {
    case 'init':
      await init(message.id)
      break
    case 'detect':
      await detect(message.id, message.data, message.width, message.height)
      break
    case 'restore':
      await restore(message.id, message.data, message.width, message.height)
      break
  }
}

scope.onmessage = (event) => {
  const message = event.data
  void handle(message).catch((error) => {
    scope.postMessage({
      type: 'error',
      id: message.id,
      message: error instanceof Error ? error.message : String(error),
    })
  })
}
