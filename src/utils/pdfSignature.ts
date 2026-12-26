/** PDF 手写签名：页面坐标换算、签名位置调整与写入，基于 pdf-lib */
import type { PDFImage } from 'pdf-lib'

/** 页面旋转角（顺时针），归一化为 0 / 90 / 180 / 270 */
export type PageRotation = 0 | 90 | 180 | 270

/** 页面几何信息，坐标以 CropBox 左下角为原点、单位为 pt */
export interface PdfPageGeometry {
  x: number
  y: number
  width: number
  height: number
  rotation: PageRotation
}

/**
 * 签名在页面上的位置，使用“显示页面坐标”：
 * 原点为旋转后显示页面的左上角，x 向右、y 向下，单位为 pt（1 倍缩放）
 */
export interface SignaturePlacement {
  x: number
  y: number
  width: number
  height: number
}

/** 签名在显示页面中的矩形（CSS 像素） */
export interface PreviewRect {
  left: number
  top: number
  width: number
  height: number
}

/** 传给 pdf-lib drawImage 的参数（PDF 用户坐标） */
export interface PdfDrawRect {
  x: number
  y: number
  width: number
  height: number
  /** 相对 PDF 用户坐标的逆时针旋转角，抵消页面 /Rotate 使签名在屏幕上保持正立 */
  rotate: PageRotation
}

export type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se'

export interface Point {
  x: number
  y: number
}

export interface CreatePlacementOptions {
  /** 签名宽度占页面宽度的比例，默认 0.28 */
  widthRatio?: number
  /** 签名最大高度占页面高度的比例，默认 0.4 */
  maxHeightRatio?: number
  /** 最小宽度（pt），默认 24 */
  minWidth?: number
}

export interface ResizeOptions {
  pageWidth: number
  pageHeight: number
  /** 最小边长（pt），默认 12 */
  minSize?: number
}

/** 缩放签名时的最小边长（pt） */
export const MIN_SIGNATURE_SIZE = 12

/** 常用签名最多保存数量 */
export const MAX_SAVED_SIGNATURES = 12

/** 判断角标是否位于左侧 / 上侧 */
function isLeftHandle(handle: ResizeHandle): boolean {
  return handle === 'nw' || handle === 'sw'
}

function isTopHandle(handle: ResizeHandle): boolean {
  return handle === 'nw' || handle === 'ne'
}

/** 归一化页面旋转角为 0 / 90 / 180 / 270 */
export function normalizePageRotation(angle: number): PageRotation {
  if (!Number.isFinite(angle)) return 0
  const normalized = (((Math.round(angle / 90) * 90) % 360) + 360) % 360
  return normalized as PageRotation
}

/** 页面在屏幕上显示时的尺寸（pt）：90° / 270° 交换宽高 */
export function getDisplayedPageSize(
  width: number,
  height: number,
  rotation: PageRotation,
): { width: number; height: number } {
  return rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height }
}

/** 显示页面坐标（pt）按缩放比例换算为预览矩形（CSS 像素） */
export function placementToPreview(placement: SignaturePlacement, scale: number): PreviewRect {
  return {
    left: placement.x * scale,
    top: placement.y * scale,
    width: placement.width * scale,
    height: placement.height * scale,
  }
}

/**
 * 把显示页面坐标中的签名矩形换算为 pdf-lib drawImage 的用户坐标参数。
 * pdf-lib 以“平移 → 旋转 → 缩放”变换单位正方形，因此旋转后的锚点为图片左下角。
 */
export function placementToDrawRect(
  geometry: PdfPageGeometry,
  placement: SignaturePlacement,
): PdfDrawRect {
  const { x: gx, y: gy, width: cw, height: ch, rotation } = geometry
  const { x, y, width, height } = placement
  switch (rotation) {
    case 90:
      return {
        x: gx + y + height,
        y: gy + x,
        width,
        height,
        rotate: 90,
      }
    case 180:
      return {
        x: gx + cw - x,
        y: gy + y + height,
        width,
        height,
        rotate: 180,
      }
    case 270:
      return {
        x: gx + cw - y - height,
        y: gy + ch - x,
        width,
        height,
        rotate: 270,
      }
    default:
      return {
        x: gx + x,
        y: gy + ch - y - height,
        width,
        height,
        rotate: 0,
      }
  }
}

/**
 * 在页面居中创建默认大小的签名位置，保持图片宽高比并限制在页面内。
 * 页面尺寸无效时返回零矩形。
 */
export function createPlacement(
  pageWidth: number,
  pageHeight: number,
  imageWidth: number,
  imageHeight: number,
  options: CreatePlacementOptions = {},
): SignaturePlacement {
  if (!(pageWidth > 0) || !(pageHeight > 0)) {
    return { x: 0, y: 0, width: 0, height: 0 }
  }
  const widthRatio = options.widthRatio ?? 0.28
  const maxHeightRatio = options.maxHeightRatio ?? 0.4
  const minWidth = Math.min(options.minWidth ?? 24, pageWidth)
  const aspect = imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : 1

  let width = Math.min(pageWidth, Math.max(minWidth, pageWidth * widthRatio))
  let height = width / aspect
  const maxHeight = pageHeight * Math.min(1, Math.max(0, maxHeightRatio))
  if (height > maxHeight) {
    height = maxHeight
    width = height * aspect
  }
  return {
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  }
}

/** 按位移移动签名，并限制在页面范围内 */
export function movePlacement(
  placement: SignaturePlacement,
  dx: number,
  dy: number,
  pageWidth: number,
  pageHeight: number,
): SignaturePlacement {
  const maxX = Math.max(0, pageWidth - placement.width)
  const maxY = Math.max(0, pageHeight - placement.height)
  const nextX = Number.isFinite(dx) ? placement.x + dx : placement.x
  const nextY = Number.isFinite(dy) ? placement.y + dy : placement.y
  return {
    ...placement,
    x: Math.min(Math.max(0, nextX), maxX),
    y: Math.min(Math.max(0, nextY), maxY),
  }
}

/**
 * 拖动角点等比缩放签名：对角保持固定，取横向 / 纵向相对变化更明显的一方作为缩放依据，
 * 结果不小于最小边长且不超出页面。
 */
export function resizePlacement(
  origin: SignaturePlacement,
  handle: ResizeHandle,
  pointer: Point,
  options: ResizeOptions,
): SignaturePlacement {
  if (!(origin.width > 0) || !(origin.height > 0)) return { ...origin }
  const minSize = options.minSize ?? MIN_SIGNATURE_SIZE
  const left = isLeftHandle(handle)
  const top = isTopHandle(handle)

  // 锚点固定在对角
  const anchorX = left ? origin.x + origin.width : origin.x
  const anchorY = top ? origin.y + origin.height : origin.y

  const rawWidth = left ? Math.max(0, anchorX - pointer.x) : Math.max(0, pointer.x - anchorX)
  const rawHeight = top ? Math.max(0, anchorY - pointer.y) : Math.max(0, pointer.y - anchorY)
  const scaleX = Number.isFinite(rawWidth) ? rawWidth / origin.width : 1
  const scaleY = Number.isFinite(rawHeight) ? rawHeight / origin.height : 1
  const scale = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY

  // 缩放后向锚点所在一侧延伸，可用空间由锚点到页面边缘的距离决定
  const availableWidth = left ? anchorX : Math.max(0, options.pageWidth - anchorX)
  const availableHeight = top ? anchorY : Math.max(0, options.pageHeight - anchorY)
  const maxScale = Math.max(
    0,
    Math.min(availableWidth / origin.width, availableHeight / origin.height),
  )
  const minScale = Math.min(maxScale, Math.max(minSize / origin.width, minSize / origin.height))
  const clamped = Math.min(Math.max(scale, minScale), maxScale)
  // 乘法可能带来极小的浮点误差，显式限制在可用空间内
  const width = Math.min(origin.width * clamped, availableWidth)
  const height = Math.min(origin.height * clamped, availableHeight)
  return {
    x: left ? Math.max(0, anchorX - width) : anchorX,
    y: top ? Math.max(0, anchorY - height) : anchorY,
    width,
    height,
  }
}

/** 本地日期格式化为 YYYY-MM-DD，作为日期戳文本 */
export function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** 解码 base64 data URL（画布生成的 PNG） */
export function decodeDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl)
  if (!match) throw new Error('INVALID_DATA_URL')
  const binary = atob(match[2].replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return { mime: match[1], bytes }
}

/** 保存在 localStorage 中的常用签名 */
export interface SavedSignature {
  id: string
  dataUrl: string
  width: number
  height: number
  createdAt: number
}

/** 校验 PNG Data URL 是否带有可解码的 base64 内容 */
function isPngDataUrl(value: string): boolean {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  return !!match && match[1].length % 4 === 0
}

/** 解析常用签名存储内容，过滤无效记录并限制数量 */
export function parseSavedSignatures(raw: string | null | undefined): SavedSignature[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const result: SavedSignature[] = []
  const ids = new Set<string>()
  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const { id, dataUrl, width, height, createdAt } = record
    if (
      typeof id !== 'string' ||
      !id ||
      ids.has(id) ||
      typeof dataUrl !== 'string' ||
      // 与 applyPdfSignatures 的 embedPng 保持一致，只接受带内容的 PNG
      !isPngDataUrl(dataUrl) ||
      typeof width !== 'number' ||
      !Number.isFinite(width) ||
      width <= 0 ||
      typeof height !== 'number' ||
      !Number.isFinite(height) ||
      height <= 0
    ) {
      continue
    }
    ids.add(id)
    result.push({
      id,
      dataUrl,
      width,
      height,
      createdAt: typeof createdAt === 'number' && Number.isFinite(createdAt) ? createdAt : 0,
    })
    if (result.length >= MAX_SAVED_SIGNATURES) break
  }
  return result
}

/** 待写入 PDF 的签名或日期戳元素 */
export interface PdfSignatureItem {
  /** 0 起页码 */
  page: number
  /** PNG data URL（透明签名图或日期戳图），其他格式会被拒绝 */
  dataUrl: string
  x: number
  y: number
  width: number
  height: number
}

/** 将签名与日期戳以高清 PNG 写入原 PDF 的对应页面并返回新 PDF */
export async function applyPdfSignatures(file: Blob, items: PdfSignatureItem[]): Promise<Blob> {
  if (!items.length) throw new Error('EMPTY_SIGNATURES')
  const { PDFDocument, degrees } = await import('pdf-lib')
  const doc = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()), {
    updateMetadata: false,
  })
  const pages = doc.getPages()
  const embedded = new Map<string, PDFImage>()

  for (const item of items) {
    const page = pages[item.page]
    if (!page) continue
    const box = page.getCropBox()
    const geometry: PdfPageGeometry = {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      rotation: normalizePageRotation(page.getRotation().angle),
    }
    const draw = placementToDrawRect(geometry, item)
    let image = embedded.get(item.dataUrl)
    if (!image) {
      const { mime, bytes } = decodeDataUrl(item.dataUrl)
      if (mime !== 'image/png') throw new Error('UNSUPPORTED_SIGNATURE_FORMAT')
      image = await doc.embedPng(bytes)
      embedded.set(item.dataUrl, image)
    }
    page.drawImage(image, {
      x: draw.x,
      y: draw.y,
      width: draw.width,
      height: draw.height,
      rotate: degrees(draw.rotate),
    })
  }

  const bytes = await doc.save({ useObjectStreams: true })
  return new Blob([bytes], { type: 'application/pdf' })
}
