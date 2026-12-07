/** qpdf WASM 的 Worker 封装，避免压缩/加密时阻塞界面 */
import type { EncryptOptions, Inspection, OptimizeOptions } from '@arshad-shah/qpdf-wasm'

export interface QpdfBytesResult {
  bytes: Uint8Array
  warnings: string[]
}

export interface QpdfRunResult {
  exitCode: number
  stdout: string
  stderr: string
  files: Record<string, Uint8Array>
}

export class QpdfOperationError extends Error {
  readonly code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'QpdfOperationError'
    this.code = code
  }
}

interface WorkerResponse {
  id: number
  ok: boolean
  result?: unknown
  error?: { message: string; code?: string }
}

let worker: Worker | null = null
let sequence = 0
const pending = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (reason: unknown) => void }
>()

function rejectAll(reason: unknown) {
  for (const { reject } of pending.values()) reject(reason)
  pending.clear()
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/qpdf.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const { id, ok, result, error } = event.data
      const entry = pending.get(id)
      if (!entry) return
      pending.delete(id)
      if (ok) {
        entry.resolve(result)
      } else {
        entry.reject(new QpdfOperationError(error?.message ?? 'qpdf 处理失败', error?.code))
      }
    }
    worker.onerror = (event) => {
      rejectAll(new QpdfOperationError(event.message || 'qpdf Worker 加载失败', 'WASM_ERROR'))
      worker?.terminate()
      worker = null
    }
  }
  return worker
}

function call<T>(op: string, bytes: Uint8Array, options?: unknown, password?: string): Promise<T> {
  const target = getWorker()
  const id = ++sequence
  const payload = bytes.slice()
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
    target.postMessage({ id, op, bytes: payload, options, password }, [payload.buffer])
  })
}

export function qpdfOptimize(
  bytes: Uint8Array,
  options: OptimizeOptions,
): Promise<QpdfBytesResult> {
  return call<QpdfBytesResult>('optimize', bytes, options)
}

export function qpdfEncrypt(
  bytes: Uint8Array,
  options: EncryptOptions,
): Promise<QpdfBytesResult> {
  return call<QpdfBytesResult>('encrypt', bytes, options)
}

export function qpdfDecrypt(bytes: Uint8Array, password: string): Promise<QpdfBytesResult> {
  return call<QpdfBytesResult>('decrypt', bytes, undefined, password)
}

export function qpdfInspect(bytes: Uint8Array, password?: string): Promise<Inspection> {
  return call<Inspection>('inspect', bytes, undefined, password)
}

export interface QpdfCheckResult {
  warnings: string[]
}

/** qpdf --check，仅返回警告；结构无法解析时抛出 QpdfOperationError */
export function qpdfCheck(bytes: Uint8Array): Promise<QpdfCheckResult> {
  return call<QpdfCheckResult>('check', bytes)
}

/** 执行原始 qpdf 命令，用于版本转换等未封装的参数组合 */
export function qpdfRun(
  args: string[],
  files: Record<string, Uint8Array>,
): Promise<QpdfRunResult> {
  const target = getWorker()
  const id = ++sequence
  const copied: Record<string, Uint8Array> = {}
  for (const [name, bytes] of Object.entries(files)) copied[name] = bytes.slice()
  return new Promise<QpdfRunResult>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
    target.postMessage({ id, op: 'run', args, files: copied })
  })
}
