/** 办公辅助工具共用的类型 */

export type ScanItemStatus = 'idle' | 'pending' | 'done' | 'error'

/** 批量图片输入的条目（由父组件维护，输入组件只负责展示与交互） */
export interface ScanInputItem {
  id: number
  name: string
  size: number
  url: string
  status: ScanItemStatus
}

export type OcrStage = 'loading' | 'recognizing'

export interface OcrProgress {
  stage: OcrStage
  progress: number
}

export interface InvoiceInfo {
  type?: string
  code?: string
  number?: string
  amount?: string
  date?: string
  checkCode?: string
  raw: string
}

export interface DecodedCode {
  text: string
  format: string
}
