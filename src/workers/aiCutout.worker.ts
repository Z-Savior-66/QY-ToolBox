// 模型：U2NetP（Apache-2.0，rembg 同源轻量权重），输入 320×320
import type * as OrtNamespace from 'onnxruntime-web/webgpu'
import type { CutoutWorkerRequest, CutoutWorkerResponse } from '@/types/aiCutout'

const scope = self as unknown as {
  postMessage: (message: CutoutWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<CutoutWorkerRequest>) => void) | null
  location: Location
  navigator: Navigator
}

const INPUT_SIZE = 320
const MODEL = { name: 'u2netp.onnx', size: 4574861 } as const
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

const REMOTE_URLS = [
  'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
]

const appBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`
const modelBase = new URL(`${appBase}models/`, scope.location.origin).href
const configuredModelBase = (import.meta.env.VITE_AI_MODEL_BASE_URL as string | undefined)?.trim()
const ortBase = new URL(`${appBase}ort-image/`, scope.location.origin).href
const cacheKey = `${scope.location.origin}/__qingyan_ai_models__/${MODEL.name}`

let ortPromise: Promise<typeof OrtNamespace> | null = null
let session: OrtNamespace.InferenceSession | null = null
let provider: 'webgpu' | 'wasm' = 'wasm'

function postProgress(
  id: number,
  stage: 'download' | 'load',
  fraction: number,
  loaded?: number,
  total?: number,
) {
  scope.postMessage({ type: 'progress', id, stage, fraction, loaded, total })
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

async function fetchModel(id: number): Promise<ArrayBuffer> {
  const cache = await openModelCache()
  if (cache) {
    try {
      const cached = await cache.match(cacheKey)
      if (cached) {
        postProgress(id, 'load', 1)
        return await cached.arrayBuffer()
      }
    } catch {
      // 忽略缓存读取失败
    }
  }

  const urls = [
    ...(configuredModelBase ? [`${configuredModelBase.replace(/\/?$/, '/')}${MODEL.name}`] : []),
    `${modelBase}${MODEL.name}`,
    ...REMOTE_URLS,
  ]

  for (const url of urls) {
    try {
      const response = await fetch(url)
      if (!response.ok) continue
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('text/html')) continue
      const total = Number(response.headers.get('content-length')) || MODEL.size
      const reader = response.body?.getReader()
      if (!reader) {
        const buffer = await response.arrayBuffer()
        if (buffer.byteLength < MODEL.size * 0.9) continue
        postProgress(id, 'load', 1)
        return buffer
      }
      const chunks: Uint8Array[] = []
      let loaded = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        loaded += value.length
        postProgress(id, 'download', Math.min(0.99, loaded / total), loaded, total)
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'application/octet-stream' })
      const buffer = await blob.arrayBuffer()
      if (buffer.byteLength < MODEL.size * 0.9) continue
      postProgress(id, 'load', 1)
      if (cache) {
        try {
          await cache.put(cacheKey, new Response(blob))
        } catch {
          // 配额不足时忽略
        }
      }
      return buffer
    } catch {
      // 尝试下一个来源
    }
  }
  throw new Error('抠图模型下载失败，请检查网络后重试')
}

async function createSession(buffer: ArrayBuffer): Promise<OrtNamespace.InferenceSession> {
  const ort = await getOrt()
  const hasGpu = Boolean((scope.navigator as Navigator & { gpu?: unknown }).gpu)
  if (hasGpu) {
    try {
      const created = await ort.InferenceSession.create(new Uint8Array(buffer), {
        executionProviders: ['webgpu'],
      })
      provider = 'webgpu'
      return created
    } catch {
      // WebGPU 不可用时回退 WASM
    }
  }
  provider = 'wasm'
  return ort.InferenceSession.create(new Uint8Array(buffer), {
    executionProviders: ['wasm'],
  })
}

async function init(id: number) {
  if (!session) {
    const buffer = await fetchModel(id)
    postProgress(id, 'load', 1)
    session = await createSession(buffer)
  }
  scope.postMessage({ type: 'init-done', id, provider })
}

async function segment(
  id: number,
  data: Uint8ClampedArray,
  width: number,
  height: number,
) {
  if (!session) throw new Error('抠图模型尚未加载')
  const ort = await getOrt()

  const bitmap = await createImageBitmap(new ImageData(new Uint8ClampedArray(data), width, height))
  const canvas = new OffscreenCanvas(INPUT_SIZE, INPUT_SIZE)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建抠图画布')
  ctx.drawImage(bitmap, 0, 0, INPUT_SIZE, INPUT_SIZE)
  bitmap.close()
  const image = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE)
  const plane = INPUT_SIZE * INPUT_SIZE
  const input = new Float32Array(plane * 3)
  for (let p = 0; p < plane; p++) {
    const i = p * 4
    input[p] = (image.data[i] / 255 - MEAN[0]) / STD[0]
    input[plane + p] = (image.data[i + 1] / 255 - MEAN[1]) / STD[1]
    input[plane * 2 + p] = (image.data[i + 2] / 255 - MEAN[2]) / STD[2]
  }

  const tensor = new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE])
  const outputs = await session.run({ [session.inputNames[0]]: tensor })
  const output = outputs[session.outputNames[0]]?.data as Float32Array | undefined
  if (!output) throw new Error('抠图模型未返回结果')

  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < output.length; i++) {
    if (output[i] < min) min = output[i]
    if (output[i] > max) max = output[i]
  }
  const range = max - min || 1
  const alpha = new Uint8ClampedArray(plane)
  for (let i = 0; i < plane; i++) {
    alpha[i] = ((output[i] - min) / range) * 255
  }

  scope.postMessage(
    { type: 'segment-done', id, width: INPUT_SIZE, height: INPUT_SIZE, data: alpha },
    [alpha.buffer],
  )
}

async function handle(message: CutoutWorkerRequest) {
  switch (message.type) {
    case 'init':
      await init(message.id)
      break
    case 'segment':
      await segment(message.id, message.data, message.width, message.height)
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
