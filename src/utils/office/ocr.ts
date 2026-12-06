/** 本地 OCR 与按需下载语言包的封装（tesseract.js） */
import type { OcrProgress } from '@/types/office'
import type { MessageKey } from '@/composables/useI18n'

type TesseractModule = typeof import('tesseract.js')
export type OcrWorker = Awaited<ReturnType<TesseractModule['createWorker']>>

export interface OcrLanguage {
  code: string
  labelKey: MessageKey
  /** 需要从远程加载的语言包 */
  remote: boolean
}

export const OCR_LANGUAGES: OcrLanguage[] = [
  { code: 'chi_sim', labelKey: 'office.ocr.langChiSim', remote: false },
  { code: 'eng', labelKey: 'office.ocr.langEng', remote: false },
  { code: 'chi_tra', labelKey: 'office.ocr.langChiTra', remote: true },
  { code: 'jpn', labelKey: 'office.ocr.langJpn', remote: true },
  { code: 'kor', labelKey: 'office.ocr.langKor', remote: true },
  { code: 'fra', labelKey: 'office.ocr.langFra', remote: true },
  { code: 'deu', labelKey: 'office.ocr.langDeu', remote: true },
  { code: 'spa', labelKey: 'office.ocr.langSpa', remote: true },
  { code: 'rus', labelKey: 'office.ocr.langRus', remote: true },
]

const REMOTE_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0'

export function needsRemoteLanguage(langs: string[]): boolean {
  const local = new Set(OCR_LANGUAGES.filter((item) => !item.remote).map((item) => item.code))
  return langs.some((code) => !local.has(code))
}

export async function createOcrWorker(
  langs: string[],
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrWorker> {
  const mod = (await import('tesseract.js')) as TesseractModule & { default?: TesseractModule }
  const Tesseract = mod.default ?? mod
  const prefix = import.meta.env.BASE_URL || '/'
  // 传入普通数组，Vue 响应式代理无法被 Worker 结构化克隆
  const languageList = [...langs]
  const remote = needsRemoteLanguage(languageList)
  return Tesseract.createWorker(languageList, 1, {
    workerPath: `${prefix}tesseract/worker.min.js`,
    corePath: `${prefix}tesseract`,
    langPath: remote ? REMOTE_LANG_PATH : `${prefix}models/tesseract`,
    gzip: true,
    logger: (message) => {
      if (!onProgress) return
      const progress = Math.max(0, Math.min(1, message.progress || 0))
      if (message.status === 'recognizing text') {
        onProgress({ stage: 'recognizing', progress })
      } else if (
        message.status === 'loading language traineddata' ||
        message.status === 'initializing api'
      ) {
        onProgress({ stage: 'loading', progress })
      }
    },
  })
}

export interface OcrResult {
  text: string
  confidence: number
}

export async function recognizeImage(
  worker: OcrWorker,
  image: HTMLCanvasElement,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrResult> {
  const result = await worker.recognize(image, {}, { text: true })
  onProgress?.({ stage: 'recognizing', progress: 1 })
  return {
    text: result.data.text ?? '',
    confidence: result.data.confidence ?? 0,
  }
}
