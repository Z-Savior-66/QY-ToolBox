import { reactive } from 'vue'
import { ProcessCancelledError } from '@/utils/image'
import type { AiFaceDetection, AiWorkerRequest, AiWorkerResponse } from '@/types/ai'

export type AiFaceStatus = 'idle' | 'downloading' | 'loading' | 'ready' | 'error'

/** AI 人脸修复的全局状态，供设置面板与任务队列共享 */
export const aiFaceState = reactive({
  status: 'idle' as AiFaceStatus,
  fraction: 0,
  model: '',
  provider: '' as 'webgpu' | 'wasm' | '',
  error: '',
})

export interface AiFaceRestoreResult {
  canvas: HTMLCanvasElement
  faceCount: number
}

const DET_SIZE = 640
const FACE_SIZE = 512
const MAX_FACES = 8
const MIN_FACE_SIZE = 28

/** FFHQ 512 对齐模板：左眼、右眼、鼻尖、左嘴角、右嘴角 */
const FACE_TEMPLATE: [number, number][] = [
  [192.98138, 239.94708],
  [318.90277, 240.1936],
  [256.63416, 314.01935],
  [201.26117, 371.41043],
  [313.08905, 371.15118],
]

let worker: Worker | null = null
let seq = 1
let initPromise: Promise<void> | null = null
let maskCanvas: HTMLCanvasElement | null = null
const pending = new Map<
  number,
  { resolve: (value: AiWorkerResponse) => void; reject: (error: Error) => void }
>()
const progressListeners = new Set<(fraction: number, detail: string) => void>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/aiFaceRestore.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
    const message = event.data
    if (message.type === 'progress') {
      aiFaceState.fraction = message.fraction
      aiFaceState.model = message.model
      aiFaceState.status = message.stage === 'download' ? 'downloading' : 'loading'
      const detail = `${message.stage}:${message.model}`
      for (const listener of progressListeners) listener(message.fraction, detail)
      return
    }

    const request = pending.get(message.id)
    if (!request) return
    pending.delete(message.id)

    if (message.type === 'error') {
      request.reject(new Error(message.message))
      return
    }
    if (message.type === 'init-done') {
      aiFaceState.provider = message.provider
    }
    request.resolve(message)
  }
  worker.onerror = (event) => {
    const error = new Error(event.message || 'AI 模型运行失败')
    aiFaceState.status = 'error'
    aiFaceState.error = error.message
    for (const request of pending.values()) request.reject(error)
    pending.clear()
  }
  return worker
}

function request<T extends AiWorkerResponse>(
  message: AiWorkerRequest,
  transfer?: Transferable[],
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    pending.set(message.id, {
      resolve: resolve as (value: AiWorkerResponse) => void,
      reject,
    })
    if (transfer) getWorker().postMessage(message, transfer)
    else getWorker().postMessage(message)
  })
}

/**
 * 确保模型已下载并加载。首次调用会下载约 170MB 模型并缓存。
 */
export function ensureAiFaceReady(
  onProgress?: (fraction: number, detail: string) => void,
): Promise<void> {
  if (onProgress) progressListeners.add(onProgress)
  const cleanup = () => {
    if (onProgress) progressListeners.delete(onProgress)
  }

  if (aiFaceState.status === 'ready') {
    cleanup()
    return Promise.resolve()
  }
  if (initPromise) {
    return initPromise.finally(cleanup)
  }

  aiFaceState.error = ''
  aiFaceState.fraction = 0
  if (aiFaceState.status === 'error' || aiFaceState.status === 'idle') {
    aiFaceState.status = 'loading'
  }

  const id = seq++
  initPromise = request<Extract<AiWorkerResponse, { type: 'init-done' }>>({ type: 'init', id })
    .then(() => {
      aiFaceState.status = 'ready'
      aiFaceState.fraction = 1
    })
    .catch((error) => {
      aiFaceState.status = 'error'
      aiFaceState.error = error instanceof Error ? error.message : String(error)
      throw error
    })
    .finally(() => {
      initPromise = null
      cleanup()
    })
  return initPromise
}

function similarityTransform(
  source: [number, number][],
  target: [number, number][],
): { a: number; b: number; tx: number; ty: number } | null {
  const n = Math.min(source.length, target.length)
  if (n < 2) return null
  let scx = 0
  let scy = 0
  let dcx = 0
  let dcy = 0
  for (let i = 0; i < n; i++) {
    scx += source[i][0]
    scy += source[i][1]
    dcx += target[i][0]
    dcy += target[i][1]
  }
  scx /= n
  scy /= n
  dcx /= n
  dcy /= n

  let numA = 0
  let numB = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    const x = source[i][0] - scx
    const y = source[i][1] - scy
    const u = target[i][0] - dcx
    const v = target[i][1] - dcy
    numA += x * u + y * v
    numB += x * v - y * u
    den += x * x + y * y
  }
  if (den <= 0) return null
  const a = numA / den
  const b = numB / den
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  const scale = Math.hypot(a, b)
  if (scale < 0.005 || scale > 50) return null

  return {
    a,
    b,
    tx: dcx - a * scx + b * scy,
    ty: dcy - b * scx - a * scy,
  }
}

function cropFace(
  source: HTMLCanvasElement,
  transform: { a: number; b: number; tx: number; ty: number },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = FACE_SIZE
  canvas.height = FACE_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 AI 人脸画布')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE)
  ctx.setTransform(transform.a, transform.b, -transform.b, transform.a, transform.tx, transform.ty)
  ctx.drawImage(source, 0, 0)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return canvas
}

function getFaceMask(): HTMLCanvasElement {
  if (maskCanvas) return maskCanvas
  const canvas = document.createElement('canvas')
  canvas.width = FACE_SIZE
  canvas.height = FACE_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 AI 人脸蒙版')
  ctx.filter = 'blur(22px)'
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.ellipse(256, 268, 178, 218, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.filter = 'none'
  maskCanvas = canvas
  return canvas
}

/** 把修复后的人脸亮度/色彩对齐到原图，减少接缝 */
function matchFaceTone(original: HTMLCanvasElement, restored: HTMLCanvasElement) {
  const octx = original.getContext('2d', { willReadFrequently: true })
  const rctx = restored.getContext('2d', { willReadFrequently: true })
  if (!octx || !rctx) return
  const od = octx.getImageData(0, 0, FACE_SIZE, FACE_SIZE)
  const rd = rctx.getImageData(0, 0, FACE_SIZE, FACE_SIZE)
  let sumOR = 0
  let sumOG = 0
  let sumOB = 0
  let sumRR = 0
  let sumRG = 0
  let sumRB = 0
  let count = 0

  for (let y = 90; y < 450; y += 2) {
    for (let x = 120; x < 392; x += 2) {
      const dx = (x - 256) / 120
      const dy = (y - 268) / 150
      if (dx * dx + dy * dy > 1) continue
      const i = (y * FACE_SIZE + x) * 4
      sumOR += od.data[i]
      sumOG += od.data[i + 1]
      sumOB += od.data[i + 2]
      sumRR += rd.data[i]
      sumRG += rd.data[i + 1]
      sumRB += rd.data[i + 2]
      count++
    }
  }
  if (count === 0) return

  const clampGain = (v: number) => Math.max(0.75, Math.min(1.3, v))
  const gainR = clampGain(sumOR / Math.max(1, sumRR))
  const gainG = clampGain(sumOG / Math.max(1, sumRG))
  const gainB = clampGain(sumOB / Math.max(1, sumRB))
  if (Math.abs(gainR - 1) < 0.01 && Math.abs(gainG - 1) < 0.01 && Math.abs(gainB - 1) < 0.01) {
    return
  }

  for (let i = 0; i < rd.data.length; i += 4) {
    rd.data[i] *= gainR
    rd.data[i + 1] *= gainG
    rd.data[i + 2] *= gainB
  }
  rctx.putImageData(rd, 0, 0)
}

function blendFace(
  target: HTMLCanvasElement,
  restored: HTMLCanvasElement,
  transform: { a: number; b: number; tx: number; ty: number },
) {
  const masked = document.createElement('canvas')
  masked.width = FACE_SIZE
  masked.height = FACE_SIZE
  const mctx = masked.getContext('2d')
  if (!mctx) return
  mctx.drawImage(restored, 0, 0)
  mctx.globalCompositeOperation = 'destination-in'
  mctx.drawImage(getFaceMask(), 0, 0)

  const det = transform.a * transform.a + transform.b * transform.b
  if (det <= 0) return
  const ia = transform.a / det
  const ib = transform.b / det
  const itx = -(ia * transform.tx + ib * transform.ty)
  const ity = ib * transform.tx - ia * transform.ty

  const ctx = target.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.setTransform(ia, -ib, ib, ia, itx, ity)
  ctx.drawImage(masked, 0, 0)
  ctx.restore()
}

/**
 * 检测并对图中的人脸应用 GFPGAN 修复。
 * 只重建检测到的人脸，其余区域保持原样。
 */
export async function restoreFacesOnCanvas(
  source: HTMLCanvasElement,
  onProgress?: (fraction: number) => void,
  shouldCancel?: () => boolean,
): Promise<AiFaceRestoreResult> {
  await ensureAiFaceReady()
  if (shouldCancel?.()) throw new ProcessCancelledError()

  const scale = Math.min(DET_SIZE / source.width, DET_SIZE / source.height)
  const drawWidth = Math.max(1, Math.round(source.width * scale))
  const drawHeight = Math.max(1, Math.round(source.height * scale))
  const offsetX = Math.floor((DET_SIZE - drawWidth) / 2)
  const offsetY = Math.floor((DET_SIZE - drawHeight) / 2)

  const detCanvas = document.createElement('canvas')
  detCanvas.width = DET_SIZE
  detCanvas.height = DET_SIZE
  const detCtx = detCanvas.getContext('2d', { willReadFrequently: true })
  if (!detCtx) throw new Error('无法创建人脸检测画布')
  detCtx.fillStyle = '#000'
  detCtx.fillRect(0, 0, DET_SIZE, DET_SIZE)
  detCtx.drawImage(source, offsetX, offsetY, drawWidth, drawHeight)
  const detImage = detCtx.getImageData(0, 0, DET_SIZE, DET_SIZE)

  onProgress?.(0.02)
  const detectId = seq++
  const detected = await request<Extract<AiWorkerResponse, { type: 'detect-done' }>>(
    {
      type: 'detect',
      id: detectId,
      width: DET_SIZE,
      height: DET_SIZE,
      data: detImage.data,
    },
    [detImage.data.buffer],
  )
  if (shouldCancel?.()) throw new ProcessCancelledError()

  const mapX = (value: number) => Math.max(0, Math.min(source.width, (value - offsetX) / scale))
  const mapY = (value: number) => Math.max(0, Math.min(source.height, (value - offsetY) / scale))

  const faces: AiFaceDetection[] = detected.faces
    .map((face) => ({
      ...face,
      x1: mapX(face.x1),
      y1: mapY(face.y1),
      x2: mapX(face.x2),
      y2: mapY(face.y2),
      landmarks: face.landmarks.map(([x, y]) => [mapX(x), mapY(y)] as [number, number]),
    }))
    .filter((face) => {
      const width = face.x2 - face.x1
      const height = face.y2 - face.y1
      return width >= MIN_FACE_SIZE && height >= MIN_FACE_SIZE
    })
    .sort((a, b) => (b.x2 - b.x1) * (b.y2 - b.y1) - (a.x2 - a.x1) * (a.y2 - a.y1))
    .slice(0, MAX_FACES)

  if (faces.length === 0) {
    onProgress?.(1)
    return { canvas: source, faceCount: 0 }
  }

  const output = document.createElement('canvas')
  output.width = source.width
  output.height = source.height
  const outCtx = output.getContext('2d')
  if (!outCtx) throw new Error('无法创建 AI 修复画布')
  outCtx.drawImage(source, 0, 0)

  let restoredCount = 0
  for (let index = 0; index < faces.length; index++) {
    if (shouldCancel?.()) throw new ProcessCancelledError()
    const face = faces[index]
    const transform = similarityTransform(face.landmarks, FACE_TEMPLATE)
    if (!transform) continue

    try {
      const crop = cropFace(source, transform)
      const cropCtx = crop.getContext('2d', { willReadFrequently: true })
      if (!cropCtx) continue
      const cropImage = cropCtx.getImageData(0, 0, FACE_SIZE, FACE_SIZE)
      const restoreId = seq++
      const restoredData = await request<Extract<AiWorkerResponse, { type: 'restore-done' }>>(
        {
          type: 'restore',
          id: restoreId,
          width: FACE_SIZE,
          height: FACE_SIZE,
          data: cropImage.data,
        },
        [cropImage.data.buffer],
      )
      if (shouldCancel?.()) throw new ProcessCancelledError()

      const restored = document.createElement('canvas')
      restored.width = FACE_SIZE
      restored.height = FACE_SIZE
      const restoredCtx = restored.getContext('2d')
      if (!restoredCtx) continue
      restoredCtx.putImageData(new ImageData(restoredData.data, FACE_SIZE, FACE_SIZE), 0, 0)
      matchFaceTone(crop, restored)
      blendFace(output, restored, transform)
      restoredCount++
    } catch (error) {
      // 单张人脸失败不阻断其他人脸；第一张就失败时向上报错
      if (restoredCount === 0 && index === 0) throw error
    }
    onProgress?.(0.1 + (0.9 * (index + 1)) / faces.length)
  }

  return { canvas: restoredCount > 0 ? output : source, faceCount: restoredCount }
}
