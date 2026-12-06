/** 二维码 / 条形码的生成、解析与内容识别 */
import type { DecodedCode, InvoiceInfo } from '@/types/office'

export type QrContentType = 'text' | 'wifi' | 'vcard'

export interface WifiFields {
  ssid: string
  password: string
  security: 'WPA' | 'WEP' | 'nopass'
  hidden: boolean
}

export interface VcardFields {
  name: string
  phone: string
  email: string
  org: string
  title: string
}

export interface QrPayload {
  type: QrContentType
  text: string
  wifi: WifiFields
  vcard: VcardFields
}

export interface QrRenderOptions {
  size: number
  margin: number
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H'
  dark: string
  light: string
}

function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1')
}

function escapeVcard(value: string): string {
  return value.replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1')
}

export function buildQrText(payload: QrPayload): string {
  if (payload.type === 'wifi') {
    const { ssid, password, security, hidden } = payload.wifi
    return `WIFI:T:${security};S:${escapeWifi(ssid)};P:${escapeWifi(password)};H:${hidden ? 'true' : 'false'};;`
  }
  if (payload.type === 'vcard') {
    const { name, phone, email, org, title } = payload.vcard
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVcard(name)}`, `N:${escapeVcard(name)};;;;`]
    if (org) lines.push(`ORG:${escapeVcard(org)}`)
    if (title) lines.push(`TITLE:${escapeVcard(title)}`)
    if (phone) lines.push(`TEL;TYPE=CELL:${escapeVcard(phone)}`)
    if (email) lines.push(`EMAIL:${escapeVcard(email)}`)
    lines.push('END:VCARD')
    return lines.join('\n')
  }
  return payload.text
}

export async function renderQrCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  options: QrRenderOptions,
): Promise<void> {
  const mod = await import('qrcode')
  const QRCode = mod.default ?? mod
  await QRCode.toCanvas(canvas, text, {
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: { dark: options.dark, light: options.light },
  })
}

export async function renderQrSvg(text: string, options: QrRenderOptions): Promise<string> {
  const mod = await import('qrcode')
  const QRCode = mod.default ?? mod
  return QRCode.toString(text, {
    type: 'svg',
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: { dark: options.dark, light: options.light },
  })
}

export interface ParsedQrContent {
  type: 'url' | 'wifi' | 'vcard' | 'text'
  text: string
  wifi?: { ssid: string; security: string; password: string }
  vcard?: { name: string; phone: string; email: string }
}

function unescapeWifi(value: string): string {
  return value.replace(/\\([\\;,:"])/g, '$1')
}

export function parseQrContent(text: string): ParsedQrContent {
  const trimmed = text.trim()

  if (/^WIFI:/i.test(trimmed)) {
    const fields: Record<string, string> = {}
    // 按未转义的分号切分
    const parts = trimmed.slice(5).split(/(?<!\\);/)
    for (const part of parts) {
      const index = part.indexOf(':')
      if (index <= 0) continue
      fields[part.slice(0, index).toUpperCase()] = unescapeWifi(part.slice(index + 1))
    }
    return {
      type: 'wifi',
      text,
      wifi: {
        ssid: fields.S ?? '',
        security: fields.T ?? '',
        password: fields.P ?? '',
      },
    }
  }

  if (/^BEGIN:VCARD/i.test(trimmed)) {
    const fields: Record<string, string> = {}
    for (const line of trimmed.split(/\r?\n/)) {
      const match = /^([A-Z0-9;=_-]+):(.*)$/i.exec(line)
      if (!match) continue
      const key = match[1].split(';')[0].toUpperCase()
      if (!(key in fields)) fields[key] = match[2].replace(/\\n/g, '\n')
    }
    return {
      type: 'vcard',
      text,
      vcard: {
        name: fields.FN || fields.N || '',
        phone: fields.TEL || '',
        email: fields.EMAIL || '',
      },
    }
  }

  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { type: 'url', text: trimmed }
  }

  return { type: 'text', text }
}

function formatInvoiceDate(value?: string): string | undefined {
  if (!value) return undefined
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : value
}

/** 解析增值税发票二维码（字段以逗号分隔） */
export function parseInvoiceQr(raw: string): InvoiceInfo | null {
  const info: InvoiceInfo = { raw }
  const text = raw.trim()

  // 增值税发票二维码固定 8 段：版本,发票类型,发票代码,发票号码,金额,开票日期,校验码,加密字符
  // 数电票的发票代码与校验码留空占位，因此必须按位置取值，不能回退到相邻字段
  const fields = text.split(',').map((field) => field.trim())
  if (fields.length >= 6 && /^\d{2}$/.test(fields[0])) {
    const type = fields[1] ?? ''
    info.type = /^\d{2}$/.test(type) ? type : undefined
    info.code = fields[2] || undefined
    info.number = fields[3] || undefined
    info.amount = fields[4] || undefined
    info.date = formatInvoiceDate(fields[5])
    info.checkCode = fields[6] ? fields[6].slice(-6) : undefined
    if (!info.code && !info.number && !info.amount && !info.date) return null
    return info
  }

  // 数电票常见形式：包含发票号码、开票日期与金额的 URL 参数
  try {
    const url = new URL(text)
    const get = (...keys: string[]) => keys.map((key) => url.searchParams.get(key)).find(Boolean)
    const number = get('fpdm', 'invoiceNo', 'invoice_number', 'number')
    const date = get('kprq', 'date', 'invoiceDate')
    const amount = get('je', 'amount', 'total')
    if (number || date || amount) {
      info.number = number ?? undefined
      info.date = date ?? undefined
      info.amount = amount ?? undefined
      return info
    }
  } catch {
    // 非 URL，继续按文本处理
  }

  return null
}

export type BarcodeHintKey =
  | 'office.barcode.hint.code128'
  | 'office.barcode.hint.ean13'
  | 'office.barcode.hint.ean8'
  | 'office.barcode.hint.upc'
  | 'office.barcode.hint.code39'
  | 'office.barcode.hint.itf14'
  | 'office.barcode.hint.msi'
  | 'office.barcode.hint.pharmacode'
  | 'office.barcode.hint.codabar'

export interface BarcodeFormatOption {
  value: string
  label: string
  hintKey: BarcodeHintKey
}

export const BARCODE_FORMATS: BarcodeFormatOption[] = [
  {
    value: 'CODE128',
    label: 'CODE128',
    hintKey: 'office.barcode.hint.code128',
  },
  {
    value: 'EAN13',
    label: 'EAN-13',
    hintKey: 'office.barcode.hint.ean13',
  },
  {
    value: 'EAN8',
    label: 'EAN-8',
    hintKey: 'office.barcode.hint.ean8',
  },
  {
    value: 'UPC',
    label: 'UPC-A',
    hintKey: 'office.barcode.hint.upc',
  },
  {
    value: 'CODE39',
    label: 'CODE39',
    hintKey: 'office.barcode.hint.code39',
  },
  {
    value: 'ITF14',
    label: 'ITF-14',
    hintKey: 'office.barcode.hint.itf14',
  },
  {
    value: 'MSI',
    label: 'MSI',
    hintKey: 'office.barcode.hint.msi',
  },
  {
    value: 'pharmacode',
    label: 'Pharmacode',
    hintKey: 'office.barcode.hint.pharmacode',
  },
  {
    value: 'codabar',
    label: 'Codabar',
    hintKey: 'office.barcode.hint.codabar',
  },
]

export async function decodeQrImage(file: Blob): Promise<string | null> {
  const { loadImageFromFile, canvasFromImage } = await import('./common')
  const image = await loadImageFromFile(file)
  try {
    const canvas = canvasFromImage(image, { maxSide: 2000 })
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('CANVAS_CONTEXT_UNAVAILABLE')
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const mod = await import('jsqr')
    const jsQR = mod.default ?? mod
    const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' })
    return code?.data ?? null
  } finally {
    image.src = ''
  }
}

const ZXING_FORMATS = [
  'CODE_128',
  'EAN_13',
  'EAN_8',
  'UPC_A',
  'UPC_E',
  'CODE_39',
  'CODE_93',
  'ITF',
  'CODABAR',
  'RSS_14',
] as const

export async function decodeBarcodeImage(file: Blob): Promise<DecodedCode | null> {
  const { loadImageFromFile, canvasFromImage } = await import('./common')
  const image = await loadImageFromFile(file)
  try {
    const canvas = canvasFromImage(image, { maxSide: 2400 })
    const { BrowserMultiFormatReader, BarcodeFormat } = await import('@zxing/browser')
    const reader = new BrowserMultiFormatReader()
    reader.possibleFormats = ZXING_FORMATS.map((name) => BarcodeFormat[name])
    const result = reader.decodeFromCanvas(canvas)
    const formatValue = result.getBarcodeFormat()
    const formatName =
      typeof formatValue === 'number' ? BarcodeFormat[formatValue] ?? String(formatValue) : String(formatValue)
    return { text: result.getText(), format: formatName }
  } catch {
    return null
  } finally {
    image.src = ''
  }
}
