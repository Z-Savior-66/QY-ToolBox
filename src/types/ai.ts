/** AI 人脸修复的 Worker 消息协议 */

export interface AiFaceDetection {
  score: number
  x1: number
  y1: number
  x2: number
  y2: number
  /** 顺序：右眼、左眼、鼻尖、右嘴角、左嘴角（YuNet） */
  landmarks: [number, number][]
}

export type AiWorkerRequest =
  | { type: 'init'; id: number }
  | {
      type: 'detect'
      id: number
      width: number
      height: number
      data: Uint8ClampedArray
    }
  | {
      type: 'restore'
      id: number
      width: number
      height: number
      data: Uint8ClampedArray
    }

export type AiWorkerResponse =
  | {
      type: 'progress'
      id: number
      stage: 'download' | 'load'
      model: string
      fraction: number
      loaded?: number
      total?: number
    }
  | { type: 'init-done'; id: number; provider: 'webgpu' | 'wasm' }
  | { type: 'detect-done'; id: number; faces: AiFaceDetection[] }
  | { type: 'restore-done'; id: number; data: Uint8ClampedArray }
  | { type: 'error'; id: number; message: string }
