/** 语音转写 Worker 消息协议 */

export interface TranscribeWorkerRequest {
  type: 'run'
  id: number
  /** 16kHz 单声道音频 */
  audio: Float32Array
  language: 'auto' | 'zh' | 'en'
  timestamps: boolean
}

export interface TranscribeChunk {
  start: number
  /** 未识别出结束时间时为 null */
  end: number | null
  text: string
}

export type TranscribeWorkerResponse =
  | {
      type: 'progress'
      id: number
      stage: 'download' | 'load' | 'transcribe'
      fraction: number
    }
  | { type: 'done'; id: number; text: string; chunks: TranscribeChunk[] }
  | { type: 'error'; id: number; message: string }
