/** PDF 处理核心：pdf-lib 负责页面操作，qpdf WASM 负责压缩与加密 */
import JSZip from 'jszip'
import { getBaseName } from './format'
import { qpdfDecrypt, qpdfEncrypt, qpdfOptimize } from './qpdf'

export interface PdfProbe {
  pages: number
  encrypted: boolean
  size: number
}

export interface DocResult {
  blob: Blob
  fileName: string
}

export class PdfEncryptedError extends Error {
  constructor() {
    super('PDF 已加密')
    this.name = 'PdfEncryptedError'
  }
}

export interface PdfPageState {
  /** 源文档页码（0 起） */
  index: number
  /** 额外旋转角度（0/90/180/270） */
  rotation: number
}

export interface PdfWatermarkOptions {
  text: string
  /** 字号（pt） */
  fontSize: number
  /** 0~1 */
  opacity: number
  color: string
  /** 角度 */
  rotation: number
  layout: 'tile' | 'center' | 'corner'
}

export interface PdfCompressOptions {
  objectStreams: 'generate' | 'preserve' | 'disable'
  compressStreams: boolean
  recompressFlate: boolean
  removeUnreferenced: boolean
  linearize: boolean
}

export interface PdfEncryptOptions {
  userPassword: string
  ownerPassword: string
  allowPrint: boolean
  allowCopy: boolean
  allowModify: boolean
}

async function loadPdfLib() {
  return import('pdf-lib')
}

async function loadDocument(file: Blob) {
  const { PDFDocument, EncryptedPDFError } = await loadPdfLib()
  const bytes = new Uint8Array(await file.arrayBuffer())
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (error) {
    if (
      error instanceof EncryptedPDFError ||
      (error instanceof Error &&
        (error.name === 'EncryptedPDFError' || /is encrypted/i.test(error.message)))
    ) {
      throw new PdfEncryptedError()
    }
    throw error
  }
}

async function saveDocument(doc: Awaited<ReturnType<typeof loadDocument>>): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true })
}

/** 读取 PDF 页数；加密 PDF 返回 encrypted=true */
export async function probePdf(file: Blob): Promise<PdfProbe> {
  try {
    const doc = await loadDocument(file)
    return { pages: doc.getPageCount(), encrypted: false, size: file.size }
  } catch (error) {
    if (error instanceof PdfEncryptedError) {
      return { pages: 0, encrypted: true, size: file.size }
    }
    throw error
  }
}

function clampPage(value: number, pageCount: number): number | null {
  if (!Number.isFinite(value)) return null
  const page = Math.trunc(value)
  if (page < 1 || page > pageCount) return null
  return page - 1
}

/** 解析 "1-3,5,8-10" 形式的页码范围，返回 0 起索引（去重、保留输入顺序） */
export function parsePageRanges(input: string, pageCount: number): number[] {
  const result: number[] = []
  const seen = new Set<number>()
  const parts = input
    .replace(/[，、]/g, ',')
    .split(/[\s,]+/)
    .filter(Boolean)
  for (const part of parts) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part)
    if (!match) continue
    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    const from = Math.min(start, end)
    const to = Math.max(start, end)
    for (let page = from; page <= to; page++) {
      const index = clampPage(page, pageCount)
      if (index !== null && !seen.has(index)) {
        seen.add(index)
        result.push(index)
      }
    }
  }
  return result
}

/** 生成 1..pageCount 的完整页码文本 */
export function fullPageRange(pageCount: number): string {
  return pageCount > 0 ? `1-${pageCount}` : ''
}

function sanitizeBase(name: string): string {
  return getBaseName(name).replace(/[\\/:*?"<>|]+/g, '_').trim() || '文档'
}

export async function mergePdfs(
  files: Blob[],
  onProgress?: (progress: number) => void,
): Promise<DocResult> {
  if (files.length < 2) throw new Error('至少需要两个 PDF')
  const { PDFDocument } = await loadPdfLib()
  const output = await PDFDocument.create()
  for (let i = 0; i < files.length; i++) {
    const source = await loadDocument(files[i])
    const pages = await output.copyPages(source, source.getPageIndices())
    pages.forEach((page) => output.addPage(page))
    onProgress?.((i + 1) / files.length)
  }
  const bytes = await saveDocument(output)
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    fileName: '合并文档.pdf',
  }
}

export async function splitPdf(
  file: Blob,
  pagesPerFile: number,
  onProgress?: (progress: number) => void,
): Promise<DocResult> {
  const source = await loadDocument(file)
  const pageCount = source.getPageCount()
  const perFile = Math.max(1, Math.min(pageCount, Math.round(pagesPerFile)))
  const chunks: number[][] = []
  for (let start = 0; start < pageCount; start += perFile) {
    chunks.push(Array.from({ length: Math.min(perFile, pageCount - start) }, (_, i) => start + i))
  }
  const base = sanitizeBase(file instanceof File ? file.name : '文档')
  const { PDFDocument } = await loadPdfLib()

  if (chunks.length === 1) {
    const bytes = await saveDocument(source)
    return {
      blob: new Blob([bytes], { type: 'application/pdf' }),
      fileName: `${base}.pdf`,
    }
  }

  const zip = new JSZip()
  for (let i = 0; i < chunks.length; i++) {
    const output = await PDFDocument.create()
    const pages = await output.copyPages(source, chunks[i])
    pages.forEach((page) => output.addPage(page))
    const bytes = await saveDocument(output)
    const first = chunks[i][0] + 1
    const last = chunks[i][chunks[i].length - 1] + 1
    zip.file(`${base}-第${first}-${last}页.pdf`, bytes)
    onProgress?.((i + 1) / chunks.length)
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return { blob, fileName: `${base}-拆分.zip` }
}

export async function extractPdfPages(file: Blob, rangeText: string): Promise<DocResult> {
  const source = await loadDocument(file)
  const indices = parsePageRanges(rangeText, source.getPageCount())
  if (!indices.length) throw new Error('页码范围为空')
  const { PDFDocument } = await loadPdfLib()
  const output = await PDFDocument.create()
  const pages = await output.copyPages(source, indices)
  pages.forEach((page) => output.addPage(page))
  const bytes = await saveDocument(output)
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-提取.pdf`,
  }
}

export async function deletePdfPages(file: Blob, rangeText: string): Promise<DocResult> {
  const source = await loadDocument(file)
  const pageCount = source.getPageCount()
  const remove = new Set(parsePageRanges(rangeText, pageCount))
  if (!remove.size) throw new Error('页码范围为空')
  const keep = Array.from({ length: pageCount }, (_, i) => i).filter((i) => !remove.has(i))
  if (!keep.length) throw new Error('不能删除全部页面')
  const { PDFDocument } = await loadPdfLib()
  const output = await PDFDocument.create()
  const pages = await output.copyPages(source, keep)
  pages.forEach((page) => output.addPage(page))
  const bytes = await saveDocument(output)
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-删除页面.pdf`,
  }
}

export async function organizePdfPages(
  file: Blob,
  pages: PdfPageState[],
): Promise<DocResult> {
  if (!pages.length) throw new Error('没有可导出的页面')
  const source = await loadDocument(file)
  const { PDFDocument, degrees } = await loadPdfLib()
  const output = await PDFDocument.create()
  for (const state of pages) {
    const [page] = await output.copyPages(source, [state.index])
    const baseRotation = page.getRotation().angle
    page.setRotation(degrees((baseRotation + state.rotation) % 360))
    output.addPage(page)
  }
  const bytes = await saveDocument(output)
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-页面整理.pdf`,
  }
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return { r: 255, g: 255, b: 255 }
  const value = Number.parseInt(match[1], 16)
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff }
}

/** 用 Canvas 渲染水印为透明 PNG，天然支持中文与系统字体 */
async function renderWatermarkPng(
  widthPt: number,
  heightPt: number,
  options: PdfWatermarkOptions,
): Promise<Uint8Array> {
  const scale = 1.5
  const width = Math.max(1, Math.round(widthPt * scale))
  const height = Math.max(1, Math.round(heightPt * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建水印画布')

  const { r, g, b } = parseHexColor(options.color)
  const fontSize = Math.max(4, options.fontSize) * scale
  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = Math.min(1, Math.max(0, options.opacity))
  ctx.fillStyle = `rgb(${r} ${g} ${b})`
  ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const angle = (options.rotation * Math.PI) / 180
  const text = options.text.trim() || '清砚工具箱'

  if (options.layout === 'tile') {
    const textWidth = Math.max(1, ctx.measureText(text).width)
    const stepX = textWidth + fontSize * 2
    const stepY = fontSize * 3
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.rotate(angle)
    const reach = Math.max(width, height)
    for (let y = -reach; y <= reach; y += stepY) {
      for (let x = -reach; x <= reach; x += stepX) {
        ctx.fillText(text, x, y)
      }
    }
    ctx.restore()
  } else if (options.layout === 'center') {
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.rotate(angle)
    ctx.fillText(text, 0, 0)
    ctx.restore()
  } else {
    const margin = Math.max(12, fontSize * 0.5)
    ctx.save()
    ctx.translate(width - margin, height - margin)
    ctx.rotate(angle)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('水印渲染失败'))),
      'image/png',
    )
  })
  return new Uint8Array(await blob.arrayBuffer())
}

export async function watermarkPdf(
  file: Blob,
  options: PdfWatermarkOptions,
  onProgress?: (progress: number) => void,
): Promise<DocResult> {
  const doc = await loadDocument(file)
  const pages = doc.getPages()
  const cache = new Map<string, Uint8Array>()
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]
    const { width, height } = page.getSize()
    const key = `${Math.round(width)}x${Math.round(height)}`
    let png = cache.get(key)
    if (!png) {
      png = await renderWatermarkPng(width, height, options)
      cache.set(key, png)
    }
    const image = await doc.embedPng(png)
    page.drawImage(image, { x: 0, y: 0, width, height })
    onProgress?.((i + 1) / pages.length)
  }
  const bytes = await saveDocument(doc)
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-水印.pdf`,
  }
}

export async function compressPdf(
  file: Blob,
  options: PdfCompressOptions,
): Promise<DocResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const result = await qpdfOptimize(bytes, options)
  return {
    blob: new Blob([result.bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-压缩.pdf`,
  }
}

export async function encryptPdf(file: Blob, options: PdfEncryptOptions): Promise<DocResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const userPassword = options.userPassword
  if (!userPassword) throw new Error('请设置打开密码')
  const ownerPassword = options.ownerPassword || userPassword
  const result = await qpdfEncrypt(bytes, {
    userPassword,
    ownerPassword,
    permissions: {
      print: options.allowPrint ? 'full' : 'none',
      extract: options.allowCopy,
      modify: options.allowModify ? 'all' : 'none',
      annotate: options.allowModify,
      form: options.allowModify,
      assemble: options.allowModify,
      modifyOther: options.allowModify,
    },
  })
  return {
    blob: new Blob([result.bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-加密.pdf`,
  }
}

export async function unlockPdf(file: Blob, password: string): Promise<DocResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const result = await qpdfDecrypt(bytes, password)
  return {
    blob: new Blob([result.bytes], { type: 'application/pdf' }),
    fileName: `${sanitizeBase(file instanceof File ? file.name : '文档')}-解锁.pdf`,
  }
}
