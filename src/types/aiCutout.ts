/** AI 主体抠图 Worker 消息协议 */
export type CutoutWorkerRequest =
  | { type: 'init'; id: number }
  | {
      type: 'segment'
      id: number
      width: number
      height: number
      data: Uint8ClampedArray
    }

export type CutoutWorkerResponse =
  | {
      type: 'progress'
      id: number
      stage: 'download' | 'load'
      fraction: number
      loaded?: number
      total?: number
    }
  | { type: 'init-done'; id: number; provider: 'webgpu' | 'wasm' }
  | {
      type: 'segment-done'
      id: number
      width: number
      height: number
      data: Uint8ClampedArray
    }
  | { type: 'error'; id: number; message: string }
