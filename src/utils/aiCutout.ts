import { reactive } from 'vue'
import type { CutoutWorkerRequest, CutoutWorkerResponse } from '@/types/aiCutout'

export type CutoutStatus = 'idle' | 'downloading' | 'loading' | 'ready' | 'error'

/** AI 抠图全局状态，供界面展示模型加载进度 */
export const aiCutoutState = reactive({
  status: 'idle' as CutoutStatus,
  fraction: 0,
  provider: '' as 'webgpu' | 'wasm' | '',
  error: '',
})

export interface CutoutOptions {
  /** 边缘羽化像素 */
  feather: number
  /** 0-100，越高越严格地剔除低置信区域 */
  threshold: number
  /** null 表示透明背景 */
  background: string | null
}

let worker: Worker | null = null
let seq = 1
let initPromise: Promise<void> | null = null
const pending = new Map<
  number,
  { resolve: (value: CutoutWorkerResponse) => void; reject: (error: Error) => void }
>()
const progressListeners = new Set<(fraction: number) => void>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/aiCutout.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker.onmessage = (event: MessageEvent<CutoutWorkerResponse>) => {
    const message = event.data
    if (message.type === 'progress') {
      aiCutoutState.fraction = message.fraction
      aiCutoutState.status = message.stage === 'download' ? 'downloading' : 'loading'
      for (const listener of progressListeners) listener(message.fraction)
      return
    }
    const request = pending.get(message.id)
    if (!request) return
    pending.delete(message.id)
    if (message.type === 'error') {
      request.reject(new Error(message.message))
      return
    }
    if (message.type === 'init-done') aiCutoutState.provider = message.provider
    request.resolve(message)
  }
  worker.onerror = (event) => {
    const error = new Error(event.message || 'AI 抠图运行失败')
    aiCutoutState.status = 'error'
    aiCutoutState.error = error.message
    for (const request of pending.values()) request.reject(error)
    pending.clear()
  }
  return worker
}

function request<T extends CutoutWorkerResponse>(
  message: CutoutWorkerRequest,
  transfer?: Transferable[],
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    pending.set(message.id, {
      resolve: resolve as (value: CutoutWorkerResponse) => void,
      reject,
    })
    if (transfer) getWorker().postMessage(message, transfer)
    else getWorker().postMessage(message)
  })
}

/** 首次使用下载约 4.4MB 模型，之后由浏览器缓存 */
export function ensureCutoutReady(onProgress?: (fraction: number) => void): Promise<void> {
  if (onProgress) progressListeners.add(onProgress)
  const cleanup = () => {
    if (onProgress) progressListeners.delete(onProgress)
  }
  if (aiCutoutState.status === 'ready') {
    cleanup()
    return Promise.resolve()
  }
  if (initPromise) return initPromise.finally(cleanup)

  aiCutoutState.error = ''
  aiCutoutState.fraction = 0
  if (aiCutoutState.status !== 'downloading') aiCutoutState.status = 'loading'
  const id = seq++
  initPromise = request<Extract<CutoutWorkerResponse, { type: 'init-done' }>>({ type: 'init', id })
    .then(() => {
      aiCutoutState.status = 'ready'
      aiCutoutState.fraction = 1
    })
    .catch((error) => {
      aiCutoutState.status = 'error'
      aiCutoutState.error = error instanceof Error ? error.message : String(error)
      throw error
    })
    .finally(() => {
      initPromise = null
      cleanup()
    })
  return initPromise
}

function scaleDown(source: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const ratio = Math.min(1, maxSide / Math.max(source.width, source.height))
  if (ratio >= 1) return source
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * ratio))
  canvas.height = Math.max(1, Math.round(source.height * ratio))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建抠图画布')
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/**
 * 对整张图片做主体抠图。
 * 模型在 320×320 下推理，蒙版按原图尺寸回填并做阈值/羽化处理。
 */
export async function cutoutImage(
  source: HTMLCanvasElement,
  options: CutoutOptions,
): Promise<HTMLCanvasElement> {
  await ensureCutoutReady()
  const inputCanvas = scaleDown(source, 1280)
  const ctx = inputCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法读取图片像素')
  const image = ctx.getImageData(0, 0, inputCanvas.width, inputCanvas.height)
  const id = seq++
  const result = await request<Extract<CutoutWorkerResponse, { type: 'segment-done' }>>(
    {
      type: 'segment',
      id,
      width: inputCanvas.width,
      height: inputCanvas.height,
      data: image.data,
    },
    [image.data.buffer],
  )

  const maskSource = document.createElement('canvas')
  maskSource.width = result.width
  maskSource.height = result.height
  const maskCtx = maskSource.getContext('2d')
  if (!maskCtx) throw new Error('无法创建蒙版画布')
  const maskImage = new ImageData(result.width, result.height)
  const threshold = Math.max(0, Math.min(100, options.threshold)) / 100
  for (let i = 0; i < result.data.length; i++) {
    let value = result.data[i]
    if (threshold > 0) {
      value = value <= threshold * 255 ? 0 : Math.min(255, (value - threshold * 255) / (1 - threshold))
    }
    const offset = i * 4
    maskImage.data[offset] = 255
    maskImage.data[offset + 1] = 255
    maskImage.data[offset + 2] = 255
    maskImage.data[offset + 3] = value
  }
  maskCtx.putImageData(maskImage, 0, 0)

  const cut = document.createElement('canvas')
  cut.width = source.width
  cut.height = source.height
  const cutCtx = cut.getContext('2d')
  if (!cutCtx) throw new Error('无法创建抠图画布')
  cutCtx.drawImage(source, 0, 0)
  cutCtx.globalCompositeOperation = 'destination-in'
  if (options.feather > 0) {
    const blur = options.feather * (source.width / inputCanvas.width)
    cutCtx.filter = `blur(${Math.max(0.3, blur)}px)`
  }
  cutCtx.drawImage(maskSource, 0, 0, source.width, source.height)
  cutCtx.filter = 'none'
  cutCtx.globalCompositeOperation = 'source-over'

  if (!options.background) return cut
  const output = document.createElement('canvas')
  output.width = source.width
  output.height = source.height
  const outCtx = output.getContext('2d')
  if (!outCtx) throw new Error('无法创建输出画布')
  outCtx.fillStyle = options.background
  outCtx.fillRect(0, 0, output.width, output.height)
  outCtx.drawImage(cut, 0, 0)
  return output
}
