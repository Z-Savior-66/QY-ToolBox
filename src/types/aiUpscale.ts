/** AI 图片放大 Worker 消息协议 */

export interface UpscaleWorkerRequest {
  type: 'run'
  id: number
  width: number
  height: number
  /** RGBA 像素数据 */
  data: Uint8ClampedArray
}

export type UpscaleWorkerResponse =
  | {
      type: 'progress'
      id: number
      stage: 'download' | 'load' | 'tiles'
      fraction: number
    }
  | { type: 'done'; id: number; width: number; height: number; data: Uint8ClampedArray }
  | { type: 'error'; id: number; message: string }
