/** 画笔局部消除 Worker 消息协议 */

export interface InpaintWorkerRequest {
  type: 'run'
  id: number
  width: number
  height: number
  radius: number
  /** RGBA 像素数据 */
  pixels: Uint8ClampedArray
  /** 掩码：非 0 表示需要修复 */
  mask: Uint8Array
}

export type InpaintWorkerResponse =
  | { type: 'progress'; id: number; progress: number }
  | {
      type: 'done'
      id: number
      width: number
      height: number
      pixels: Uint8ClampedArray
    }
  | { type: 'error'; id: number; message: string }
