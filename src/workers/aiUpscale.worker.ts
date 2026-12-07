// 模型：Swin2SR（Apache-2.0，mv-lab/swin2sr）x2 超分，按 192px 分块推理
import type * as OrtNamespace from 'onnxruntime-web/webgpu'
import type { UpscaleWorkerRequest, UpscaleWorkerResponse } from '@/types/aiUpscale'

const scope = self as unknown as {
  postMessage: (message: UpscaleWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<UpscaleWorkerRequest>) => void) | null
  location: Location
  navigator: Navigator
}

const TILE = 192
const OVERLAP = 16
const ALIGN = 8
const MAX_INPUT = 1024

const MODELS = {
  webgpu: { name: 'model_fp16.onnx', size: 32428109 },
  wasm: { name: 'model_quantized.onnx', size: 21471413 },
} as const

const REMOTE_BASE =
  'https://huggingface.co/Xenova/swin2SR-classical-sr-x2-64/resolve/main/onnx'

const appBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`
const modelBase = new URL(`${appBase}models/swin2sr/`, scope.location.origin).href
const configuredModelBase = (import.meta.env.VITE_AI_MODEL_BASE_URL as string | undefined)?.trim()
const ortBase = new URL(`${appBase}ort-image/`, scope.location.origin).href

let ortPromise: Promise<typeof OrtNamespace> | null = null
let session: OrtNamespace.InferenceSession | null = null

function postProgress(
  id: number,
  stage: 'download' | 'load' | 'tiles',
  fraction: number,
) {
  scope.postMessage({ type: 'progress', id, stage, fraction })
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

function hasWebGPU(): boolean {
  return Boolean((scope.navigator as Navigator & { gpu?: unknown }).gpu)
}

function cacheKeyOf(name: string): string {
  return `${scope.location.origin}/__qingyan_ai_models__/swin2sr/${name}`
}

async function fetchModel(
  id: number,
  model: { name: string; size: number },
): Promise<ArrayBuffer> {
  const cache = await (async () => {
    try {
      return await caches.open('qingyan-ai-models')
    } catch {
      return null
    }
  })()
  const key = cacheKeyOf(model.name)
  if (cache) {
    try {
      const cached = await cache.match(key)
      if (cached) {
        postProgress(id, 'load', 1)
        return await cached.arrayBuffer()
      }
    } catch {
      // 忽略缓存读取失败
    }
  }

  const urls = [
    ...(configuredModelBase
      ? [`${configuredModelBase.replace(/\/?$/, '/')}swin2sr/${model.name}`]
      : []),
    `${modelBase}${model.name}`,
    `${REMOTE_BASE}/${model.name}?download=true`,
  ]

  for (const url of urls) {
    try {
      const response = await fetch(url)
      if (!response.ok) continue
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('text/html')) continue
      const total = Number(response.headers.get('content-length')) || model.size
      const reader = response.body?.getReader()
      if (!reader) {
        const buffer = await response.arrayBuffer()
        if (buffer.byteLength < model.size * 0.9) continue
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
        postProgress(id, 'download', Math.min(0.99, loaded / total))
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'application/octet-stream' })
      const buffer = await blob.arrayBuffer()
      if (buffer.byteLength < model.size * 0.9) continue
      postProgress(id, 'load', 1)
      if (cache) {
        try {
          await cache.put(key, new Response(blob))
        } catch {
          // 配额不足时忽略
        }
      }
      return buffer
    } catch {
      // 尝试下一个来源
    }
  }
  throw new Error('放大模型下载失败，请检查网络后重试')
}

async function createSession(
  id: number,
): Promise<OrtNamespace.InferenceSession> {
  const ort = await getOrt()
  if (hasWebGPU()) {
    try {
      const buffer = await fetchModel(id, MODELS.webgpu)
      postProgress(id, 'load', 1)
      const created = await ort.InferenceSession.create(new Uint8Array(buffer), {
        executionProviders: ['webgpu'],
      })
      return created
    } catch {
      // WebGPU 不可用时回退 WASM
    }
  }
  const buffer = await fetchModel(id, MODELS.wasm)
  postProgress(id, 'load', 1)
  return ort.InferenceSession.create(new Uint8Array(buffer), {
    executionProviders: ['wasm'],
  })
}

async function ensureSession(id: number): Promise<void> {
  if (session) return
  postProgress(id, 'load', 0)
  session = await createSession(id)
}

/** 对称边界索引，用于把不足 8 倍数的块补齐 */
function mirror(index: number, length: number): number {
  let value = index
  while (value < 0 || value >= length) {
    value = value < 0 ? -value - 1 : length * 2 - value - 1
  }
  return value
}

function tilePositions(total: number): number[] {
  if (total <= TILE) return [0]
  const step = TILE - OVERLAP
  const list: number[] = []
  for (let pos = 0; pos <= total - TILE; pos += step) list.push(pos)
  const last = total - TILE
  if (list[list.length - 1] !== last) list.push(last)
  return list
}

function buildTileInput(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  tileWidth: number,
  tileHeight: number,
): { input: Float32Array; paddedWidth: number; paddedHeight: number } {
  const paddedWidth = tileWidth + ((ALIGN - (tileWidth % ALIGN)) % ALIGN)
  const paddedHeight = tileHeight + ((ALIGN - (tileHeight % ALIGN)) % ALIGN)
  const plane = paddedWidth * paddedHeight
  const input = new Float32Array(plane * 3)
  for (let y = 0; y < paddedHeight; y++) {
    const sy = mirror(y, tileHeight) + y0
    for (let x = 0; x < paddedWidth; x++) {
      const sx = mirror(x, tileWidth) + x0
      const source = (sy * width + sx) * 4
      const target = y * paddedWidth + x
      input[target] = data[source] / 255
      input[plane + target] = data[source + 1] / 255
      input[plane * 2 + target] = data[source + 2] / 255
    }
  }
  return { input, paddedWidth, paddedHeight }
}

async function run(
  id: number,
  data: Uint8ClampedArray,
  width: number,
  height: number,
) {
  if (width > MAX_INPUT || height > MAX_INPUT) {
    throw new Error('图片长边不能超过 1024 像素，请先裁剪或缩小')
  }
  await ensureSession(id)
  if (!session) throw new Error('放大模型尚未加载')
  const ort = await getOrt()

  const outWidth = width * 2
  const outHeight = height * 2
  const acc = new Float32Array(outWidth * outHeight * 3)
  const weights = new Float32Array(outWidth * outHeight)
  const xs = tilePositions(width)
  const ys = tilePositions(height)
  const totalTiles = xs.length * ys.length
  const fade = OVERLAP * 2
  let done = 0

  for (const y0 of ys) {
    for (const x0 of xs) {
      const tileWidth = Math.min(TILE, width - x0)
      const tileHeight = Math.min(TILE, height - y0)
      const { input, paddedWidth, paddedHeight } = buildTileInput(
        data,
        width,
        x0,
        y0,
        tileWidth,
        tileHeight,
      )
      const tensor = new ort.Tensor('float32', input, [
        1,
        3,
        paddedHeight,
        paddedWidth,
      ])
      const outputs = await session.run({ [session.inputNames[0]]: tensor })
      const output = outputs[session.outputNames[0]]?.data as Float32Array | undefined
      if (!output) throw new Error('放大模型未返回结果')

      const outTileWidth = tileWidth * 2
      const outTileHeight = tileHeight * 2
      const outPaddedWidth = paddedWidth * 2
      const outPlane = outPaddedWidth * paddedHeight * 2
      const leftFade = x0 > 0
      const rightFade = x0 + tileWidth < width
      const topFade = y0 > 0
      const bottomFade = y0 + tileHeight < height
      const destX = x0 * 2
      const destY = y0 * 2

      for (let y = 0; y < outTileHeight; y++) {
        let wy = 1
        if (topFade) wy *= Math.min(1, y / fade)
        if (bottomFade) wy *= Math.min(1, (outTileHeight - 1 - y) / fade)
        const rowOut = (destY + y) * outWidth
        const rowSrc = y * outPaddedWidth
        for (let x = 0; x < outTileWidth; x++) {
          let wx = 1
          if (leftFade) wx *= Math.min(1, x / fade)
          if (rightFade) wx *= Math.min(1, (outTileWidth - 1 - x) / fade)
          const weight = wx * wy
          if (weight <= 0) continue
          const src = rowSrc + x
          const target = (rowOut + destX + x) * 3
          acc[target] += Math.min(1, Math.max(0, output[src])) * weight
          acc[target + 1] += Math.min(1, Math.max(0, output[outPlane + src])) * weight
          acc[target + 2] += Math.min(1, Math.max(0, output[outPlane * 2 + src])) * weight
          weights[rowOut + destX + x] += weight
        }
      }
      done++
      postProgress(id, 'tiles', done / totalTiles)
    }
  }

  const rgba = new Uint8ClampedArray(outWidth * outHeight * 4)
  for (let i = 0, j = 0; i < weights.length; i++, j += 4) {
    const weight = weights[i]
    if (weight <= 0) {
      rgba[j + 3] = 255
      continue
    }
    const slice = i * 3
    rgba[j] = (acc[slice] / weight) * 255
    rgba[j + 1] = (acc[slice + 1] / weight) * 255
    rgba[j + 2] = (acc[slice + 2] / weight) * 255
    rgba[j + 3] = 255
  }

  scope.postMessage(
    { type: 'done', id, width: outWidth, height: outHeight, data: rgba },
    [rgba.buffer],
  )
}

scope.onmessage = (event) => {
  const message = event.data
  void run(message.id, message.data, message.width, message.height).catch((error) => {
    scope.postMessage({
      type: 'error',
      id: message.id,
      message: error instanceof Error ? error.message : String(error),
    })
  })
}
