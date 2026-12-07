import { reactive } from 'vue'
import type { UpscaleWorkerRequest, UpscaleWorkerResponse } from '@/types/aiUpscale'

export type UpscaleStatus = 'idle' | 'downloading' | 'loading' | 'running' | 'ready' | 'error'

/** AI 放大全局状态，供界面展示模型加载与推理进度 */
export const aiUpscaleState = reactive({
  status: 'idle' as UpscaleStatus,
  fraction: 0,
  error: '',
})

let worker: Worker | null = null
let seq = 1

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/aiUpscale.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker.onerror = (event) => {
    aiUpscaleState.status = 'error'
    aiUpscaleState.error = event.message || 'AI 放大运行失败'
  }
  return worker
}

/**
 * 对整张图片做 2× AI 超分。
 * 输入长边限制 1024 像素，模型按 192px 分块推理并融合接缝。
 */
export function upscaleImage(source: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx) return Promise.reject(new Error('无法读取图片像素'))
  const image = ctx.getImageData(0, 0, source.width, source.height)
  const id = seq++
  aiUpscaleState.error = ''

  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    const target = getWorker()
    const cleanup = () => {
      target.removeEventListener('message', onMessage)
    }
    const onMessage = (event: MessageEvent<UpscaleWorkerResponse>) => {
      const message = event.data
      if (message.id !== id) return
      if (message.type === 'progress') {
        aiUpscaleState.fraction = message.fraction
        aiUpscaleState.status =
          message.stage === 'download'
            ? 'downloading'
            : message.stage === 'load'
              ? 'loading'
              : 'running'
        return
      }
      cleanup()
      if (message.type === 'error') {
        aiUpscaleState.status = 'error'
        aiUpscaleState.error = message.message
        reject(new Error(message.message))
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = message.width
      canvas.height = message.height
      const outCtx = canvas.getContext('2d')
      if (!outCtx) {
        reject(new Error('无法创建放大画布'))
        return
      }
      outCtx.putImageData(new ImageData(message.data, message.width, message.height), 0, 0)
      aiUpscaleState.status = 'ready'
      aiUpscaleState.fraction = 1
      resolve(canvas)
    }
    target.addEventListener('message', onMessage)
    const payload: UpscaleWorkerRequest = {
      type: 'run',
      id,
      width: source.width,
      height: source.height,
      data: image.data,
    }
    try {
      target.postMessage(payload, [image.data.buffer])
    } catch (error) {
      cleanup()
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
