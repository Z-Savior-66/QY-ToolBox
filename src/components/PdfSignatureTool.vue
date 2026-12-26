<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileSignature,
  ImagePlus,
  LoaderCircle,
  PenLine,
  Plus,
  Save,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import DocDropZone from '@/components/DocDropZone.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import { loadImageElement } from '@/utils/imageProcessing'
import { probePdf, type PdfProbe } from '@/utils/pdf'
import type { PDFDocumentProxy } from '@/utils/pdfPreview'
import {
  MAX_SAVED_SIGNATURES,
  MIN_SIGNATURE_SIZE,
  applyPdfSignatures,
  createPlacement,
  localDateString,
  movePlacement,
  parseSavedSignatures,
  placementToPreview,
  resizePlacement,
  type ResizeHandle,
  type SavedSignature,
  type SignaturePlacement,
} from '@/utils/pdfSignature'

const { t } = useI18n()

const SIGNATURE_STORAGE_KEY = 'qingyan-toolbox:pdf-signatures:v1'
const BOARD_WIDTH = 1200
const BOARD_HEIGHT = 400
const BOARD_PADDING = 14
const MAX_SOURCE_SIDE = 2400
const MAX_IMPORT_SIDE = 1200
const ZOOM_MIN = 0.25
const ZOOM_MAX = 4
const ZOOM_FACTOR = 1.25
const DATE_STAMP_COLOR = '#111827'

const PEN_COLORS = [
  { value: '#111827', labelKey: 'pdfSignature.colorInk' },
  { value: '#1d4ed8', labelKey: 'pdfSignature.colorBlue' },
  { value: '#dc2626', labelKey: 'pdfSignature.colorRed' },
  { value: '#0f766e', labelKey: 'pdfSignature.colorGreen' },
] as const

const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'ne', 'sw', 'se']

const HANDLE_CLASSES: Record<ResizeHandle, string> = {
  nw: '-left-1.5 -top-1.5 cursor-nwse-resize',
  ne: '-right-1.5 -top-1.5 cursor-nesw-resize',
  sw: '-left-1.5 -bottom-1.5 cursor-nesw-resize',
  se: '-right-1.5 -bottom-1.5 cursor-nwse-resize',
}

const secondaryBtnClass =
  'inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
const iconBtnClass =
  'rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-30 dark:text-gray-400 dark:hover:bg-gray-700'
const dateInputClass =
  'w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 [color-scheme:light] dark:[color-scheme:dark]'

interface SignatureImage {
  dataUrl: string
  width: number
  height: number
}

interface PlacedSignature extends SignatureImage {
  id: string
  /** 0 起页码 */
  page: number
  kind: 'signature' | 'date'
  x: number
  y: number
}

interface StrokePoint {
  x: number
  y: number
}

interface Stroke {
  color: string
  width: number
  points: StrokePoint[]
}

interface PageSize {
  width: number
  height: number
}

type Gesture =
  | {
      mode: 'move'
      id: string
      pointerId: number
      startX: number
      startY: number
      origin: SignaturePlacement
      pageWidth: number
      pageHeight: number
    }
  | {
      mode: 'resize'
      id: string
      pointerId: number
      handle: ResizeHandle
      origin: SignaturePlacement
      pageWidth: number
      pageHeight: number
    }

const file = ref<File | null>(null)
const probe = ref<PdfProbe | null>(null)
const loadingPdf = ref(false)
const exporting = ref(false)
const loadError = ref('')
const actionError = ref('')
const previewError = ref('')
const rendering = ref(false)

const pageCount = ref(0)
const pageIndex = ref(0)
const pageSize = ref<PageSize>({ width: 0, height: 0 })
const zoom = ref(1)

const items = ref<PlacedSignature[]>([])
const selectedId = ref<string | null>(null)
const draggingId = ref<string | null>(null)

const resultBlob = ref<Blob | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const penColor = ref<string>(PEN_COLORS[0].value)
const penWidth = ref(7)
const strokes = ref<Stroke[]>([])
const withDate = ref(false)
const stampDate = ref(localDateString(new Date()))
const savedSignatures = ref<SavedSignature[]>([])

const boardCanvasRef = ref<HTMLCanvasElement | null>(null)
const importInputRef = ref<HTMLInputElement | null>(null)
const previewBodyRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const overlayRef = ref<HTMLDivElement | null>(null)

let pdf: PDFDocumentProxy | null = null
let loadToken = 0
let renderToken = 0
let renderTask: { cancel: () => void } | null = null
let activeStroke: { pointerId: number; stroke: Stroke } | null = null
let gesture: Gesture | null = null

try {
  savedSignatures.value = parseSavedSignatures(localStorage.getItem(SIGNATURE_STORAGE_KEY))
} catch {
  savedSignatures.value = []
}

const currentPageItems = computed(() => items.value.filter((item) => item.page === pageIndex.value))
const pageItemCount = computed(() => currentPageItems.value.length)
const hasStrokes = computed(() => strokes.value.length > 0)
const pageStyle = computed(() => ({
  width: `${pageSize.value.width * zoom.value}px`,
  height: `${pageSize.value.height * zoom.value}px`,
}))

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function isPdf(input: File): boolean {
  return /pdf/i.test(input.type) || getFileExt(input.name).toLowerCase() === 'pdf'
}

function clearResult() {
  resultBlob.value = null
  resultName.value = ''
  resultSize.value = 0
}

function stopPdf() {
  if (renderTask) {
    renderTask.cancel()
    renderTask = null
  }
  if (pdf) {
    void pdf.destroy()
    pdf = null
  }
}

function resetDocument() {
  renderToken++
  stopPdf()
  pageCount.value = 0
  pageIndex.value = 0
  pageSize.value = { width: 0, height: 0 }
  zoom.value = 1
  rendering.value = false
  previewError.value = ''
  items.value = []
  selectedId.value = null
  draggingId.value = null
  gesture = null
  clearResult()
}

function clearFile() {
  if (exporting.value) return
  loadToken++
  loadingPdf.value = false
  file.value = null
  probe.value = null
  loadError.value = ''
  actionError.value = ''
  resetDocument()
  clearBoard()
}

/* ---------- 文件加载与预览渲染 ---------- */

function roundZoom(value: number): number {
  return Math.round(clamp(value, ZOOM_MIN, ZOOM_MAX) * 100) / 100
}

function computeFitZoom(pageWidth: number): number {
  const body = previewBodyRef.value
  if (!body || !(pageWidth > 0)) return 1
  // 预览区四周 p-8 留白
  const available = body.clientWidth - 64
  if (available <= 0) return 1
  return clamp(available / pageWidth, ZOOM_MIN, 2)
}

async function addFiles(files: File[] | FileList) {
  if (exporting.value) return
  const input = Array.from(files)[0]
  if (!input) return
  if (!isPdf(input)) {
    loadError.value = t('doc.unsupportedPdf')
    return
  }
  clearFile()
  const token = ++loadToken
  loadingPdf.value = true
  try {
    const info = await probePdf(input)
    if (token !== loadToken) return
    if (info.encrypted) {
      file.value = input
      probe.value = info
      loadError.value = t('pdfOcr.encrypted')
      return
    }
    const bytes = new Uint8Array(await input.arrayBuffer())
    const { pdfjs } = await import('@/utils/pdfPreview')
    const doc = await pdfjs.getDocument({ data: bytes }).promise
    if (token !== loadToken) {
      void doc.destroy()
      return
    }
    const firstPage = await doc.getPage(1)
    if (token !== loadToken) {
      void doc.destroy()
      return
    }
    file.value = input
    probe.value = info
    pdf = doc
    pageCount.value = doc.numPages
    pageIndex.value = 0
    const base = firstPage.getViewport({ scale: 1 })
    pageSize.value = { width: base.width, height: base.height }
    await nextTick()
    if (token !== loadToken) return
    zoom.value = roundZoom(computeFitZoom(base.width))
    await renderCurrentPage()
  } catch {
    if (token === loadToken) {
      resetDocument()
      file.value = null
      probe.value = null
      loadingPdf.value = false
      loadError.value = t('pdfOcr.invalid')
    }
  } finally {
    if (token === loadToken) loadingPdf.value = false
  }
}

defineExpose({ addFiles })

async function renderCurrentPage() {
  const doc = pdf
  const canvas = canvasRef.value
  if (!doc || !canvas) return
  const index = pageIndex.value
  const token = ++renderToken
  if (renderTask) {
    renderTask.cancel()
    renderTask = null
  }
  rendering.value = true
  previewError.value = ''
  try {
    const page = await doc.getPage(index + 1)
    if (token !== renderToken || doc !== pdf) return
    const base = page.getViewport({ scale: 1 })
    if (
      Math.abs(base.width - pageSize.value.width) > 0.01 ||
      Math.abs(base.height - pageSize.value.height) > 0.01
    ) {
      pageSize.value = { width: base.width, height: base.height }
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const viewport = page.getViewport({ scale: zoom.value * dpr })
    canvas.width = Math.max(1, Math.floor(viewport.width))
    canvas.height = Math.max(1, Math.floor(viewport.height))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const task = page.render({ canvasContext: ctx, viewport })
    renderTask = task
    await task.promise
    if (renderTask === task) renderTask = null
  } catch {
    if (token === renderToken && doc === pdf) previewError.value = t('doc.previewError')
  } finally {
    if (token === renderToken) rendering.value = false
  }
}

function setZoom(value: number) {
  if (!pdf) return
  const next = roundZoom(value)
  if (next === zoom.value) return
  zoom.value = next
  void renderCurrentPage()
}

function zoomIn() {
  setZoom(zoom.value * ZOOM_FACTOR)
}

function zoomOut() {
  setZoom(zoom.value / ZOOM_FACTOR)
}

function fitWidth() {
  setZoom(computeFitZoom(pageSize.value.width))
}

function changePage(delta: number) {
  if (!pdf) return
  const next = pageIndex.value + delta
  if (next < 0 || next >= pageCount.value) return
  selectedId.value = null
  draggingId.value = null
  gesture = null
  actionError.value = ''
  pageIndex.value = next
  pageSize.value = { width: 0, height: 0 }
  void renderCurrentPage()
}

/* ---------- 手写签名板 ---------- */

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const points = stroke.points
  if (!points.length) return
  ctx.strokeStyle = stroke.color
  ctx.fillStyle = stroke.color
  ctx.lineWidth = stroke.width
  if (points.length === 1) {
    ctx.beginPath()
    ctx.arc(points[0].x, points[0].y, stroke.width / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y)
  } else {
    // 以相邻点中点为曲线端点，让笔迹经过每个采样点且转折平滑
    for (let i = 1; i < points.length - 1; i += 1) {
      const midX = (points[i].x + points[i + 1].x) / 2
      const midY = (points[i].y + points[i + 1].y) / 2
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY)
    }
    const last = points[points.length - 1]
    ctx.lineTo(last.x, last.y)
  }
  ctx.stroke()
}

function drawBoard() {
  const canvas = boardCanvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes.value) drawStroke(ctx, stroke)
}

function boardPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): StrokePoint | null {
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  return {
    x: clamp(((clientX - rect.left) * canvas.width) / rect.width, 0, canvas.width),
    y: clamp(((clientY - rect.top) * canvas.height) / rect.height, 0, canvas.height),
  }
}

function onBoardPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (activeStroke) return
  const canvas = boardCanvasRef.value
  if (!canvas) return
  const point = boardPoint(canvas, event.clientX, event.clientY)
  if (!point) return
  event.preventDefault()
  try {
    canvas.setPointerCapture(event.pointerId)
  } catch {
    // 指针捕获不可用时仍可依靠冒泡事件绘制
  }
  const stroke: Stroke = { color: penColor.value, width: penWidth.value, points: [point] }
  strokes.value.push(stroke)
  activeStroke = { pointerId: event.pointerId, stroke }
  drawBoard()
}

function onBoardPointerMove(event: PointerEvent) {
  if (!activeStroke || event.pointerId !== activeStroke.pointerId) return
  const canvas = boardCanvasRef.value
  if (!canvas) return
  event.preventDefault()
  const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : []
  const events: PointerEvent[] = coalesced.length ? coalesced : [event]
  let appended = false
  for (const item of events) {
    const point = boardPoint(canvas, item.clientX, item.clientY)
    if (!point) continue
    const points = activeStroke.stroke.points
    const last = points[points.length - 1]
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1) continue
    points.push(point)
    appended = true
  }
  if (appended) drawBoard()
}

function onBoardPointerUp(event: PointerEvent) {
  if (!activeStroke || event.pointerId !== activeStroke.pointerId) return
  const canvas = boardCanvasRef.value
  if (canvas?.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
  activeStroke = null
}

function undoStroke() {
  if (activeStroke || !strokes.value.length) return
  strokes.value.pop()
  drawBoard()
}

function clearBoard() {
  if (activeStroke) {
    const canvas = boardCanvasRef.value
    if (canvas?.hasPointerCapture(activeStroke.pointerId)) {
      canvas.releasePointerCapture(activeStroke.pointerId)
    }
    activeStroke = null
  }
  strokes.value = []
  actionError.value = ''
  drawBoard()
}

/** 裁剪画布透明边缘并缩放为高清 PNG，签名因此保持紧致、放置后宽高比稳定 */
function trimCanvasToImage(source: HTMLCanvasElement, padding: number): SignatureImage | null {
  const width = source.width
  const height = source.height
  if (!width || !height) return null
  const ctx = source.getContext('2d')
  if (!ctx) return null
  const { data } = ctx.getImageData(0, 0, width, height)
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  const x0 = Math.max(0, minX - padding)
  const y0 = Math.max(0, minY - padding)
  const x1 = Math.min(width - 1, maxX + padding)
  const y1 = Math.min(height - 1, maxY + padding)
  const cropWidth = x1 - x0 + 1
  const cropHeight = y1 - y0 + 1
  const scale = Math.min(1, MAX_IMPORT_SIDE / Math.max(cropWidth, cropHeight))
  const outWidth = Math.max(1, Math.round(cropWidth * scale))
  const outHeight = Math.max(1, Math.round(cropHeight * scale))
  const out = document.createElement('canvas')
  out.width = outWidth
  out.height = outHeight
  const outCtx = out.getContext('2d')
  if (!outCtx) return null
  outCtx.imageSmoothingQuality = 'high'
  outCtx.drawImage(source, x0, y0, cropWidth, cropHeight, 0, 0, outWidth, outHeight)
  return { dataUrl: out.toDataURL('image/png'), width: outWidth, height: outHeight }
}

function getBoardImage(): SignatureImage | null {
  if (!strokes.value.length) return null
  const canvas = boardCanvasRef.value
  if (!canvas) return null
  return trimCanvasToImage(canvas, BOARD_PADDING)
}

/* ---------- 常用签名（localStorage） ---------- */

function persistSaved(list: SavedSignature[]): boolean {
  try {
    localStorage.setItem(SIGNATURE_STORAGE_KEY, JSON.stringify(list))
    return true
  } catch {
    actionError.value = t('pdfSignature.saveFailed')
    return false
  }
}

function saveBoardSignature() {
  actionError.value = ''
  const image = getBoardImage()
  if (!image) return
  if (savedSignatures.value.length >= MAX_SAVED_SIGNATURES) {
    actionError.value = t('pdfSignature.savedFull', { n: MAX_SAVED_SIGNATURES })
    return
  }
  const entry: SavedSignature = { id: makeId(), ...image, createdAt: Date.now() }
  const next = [entry, ...savedSignatures.value]
  if (!persistSaved(next)) return
  savedSignatures.value = next
}

function removeSavedSignature(id: string) {
  actionError.value = ''
  const next = savedSignatures.value.filter((entry) => entry.id !== id)
  if (!persistSaved(next)) return
  savedSignatures.value = next
}

/* ---------- 导入签名图片 ---------- */

function openImportPicker() {
  if (exporting.value) return
  importInputRef.value?.click()
}

async function onImportPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  if (!picked) return
  actionError.value = ''
  if (
    !/^image\/(png|jpe?g|webp)$/i.test(picked.type) &&
    !/\.(png|jpe?g|webp)$/i.test(picked.name)
  ) {
    actionError.value = t('pdfSignature.imageUnsupported')
    return
  }
  const objectUrl = URL.createObjectURL(picked)
  try {
    const image = await loadImageElement(objectUrl)
    const naturalWidth = image.naturalWidth || image.width
    const naturalHeight = image.naturalHeight || image.height
    if (!naturalWidth || !naturalHeight) throw new Error('IMPORT_FAILED')
    const downscale = Math.min(1, MAX_SOURCE_SIDE / Math.max(naturalWidth, naturalHeight))
    const source = document.createElement('canvas')
    source.width = Math.max(1, Math.round(naturalWidth * downscale))
    source.height = Math.max(1, Math.round(naturalHeight * downscale))
    const ctx = source.getContext('2d')
    if (!ctx) throw new Error('IMPORT_FAILED')
    ctx.drawImage(image, 0, 0, source.width, source.height)
    const trimmed = trimCanvasToImage(source, 8)
    if (!trimmed) throw new Error('IMPORT_FAILED')
    placeSignature(trimmed)
  } catch {
    actionError.value = t('pdfSignature.importFailed')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/* ---------- 放置签名与日期戳 ---------- */

function renderDateStamp(text: string): SignatureImage | null {
  const fontSize = 96
  const font = `500 ${fontSize}px "Archivo Variable", "PingFang SC", "Microsoft YaHei", sans-serif`
  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  if (!measureCtx) return null
  measureCtx.font = font
  const textWidth = Math.ceil(measureCtx.measureText(text).width)
  if (!textWidth) return null
  const paddingX = 24
  const width = textWidth + paddingX * 2
  const height = Math.ceil(fontSize * 1.4)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.font = font
  ctx.fillStyle = DATE_STAMP_COLOR
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, height / 2)
  return { dataUrl: canvas.toDataURL('image/png'), width, height }
}

function currentStampDate(): string {
  return stampDate.value || localDateString(new Date())
}

function dateStampSize(image: SignatureImage, size: PageSize, height: number): PageSize {
  let h = Math.min(height, size.height * 0.2)
  let w = (h * image.width) / image.height
  const maxWidth = size.width * 0.8
  if (w > maxWidth) {
    h *= maxWidth / w
    w = maxWidth
  }
  return { width: w, height: h }
}

function appendDateBelow(signature: PlacedSignature, size: PageSize) {
  const image = renderDateStamp(currentStampDate())
  if (!image) return
  const dims = dateStampSize(image, size, clamp(size.height * 0.02, 12, 22))
  const gap = Math.max(4, dims.height * 0.35)
  const x = signature.x + signature.width - dims.width
  let y = signature.y + signature.height + gap
  if (y + dims.height > size.height) y = signature.y - gap - dims.height
  const placement = movePlacement({ x, y, ...dims }, 0, 0, size.width, size.height)
  items.value.push({
    id: makeId(),
    page: signature.page,
    kind: 'date',
    dataUrl: image.dataUrl,
    ...placement,
  })
}

function placeSignature(image: SignatureImage) {
  const size = pageSize.value
  if (!size.width || !size.height) return
  actionError.value = ''
  const base = createPlacement(size.width, size.height, image.width, image.height)
  const offset = currentPageItems.value.filter((item) => item.kind === 'signature').length % 6
  const placement = movePlacement(base, offset * 14, offset * 10, size.width, size.height)
  const item: PlacedSignature = {
    id: makeId(),
    page: pageIndex.value,
    kind: 'signature',
    dataUrl: image.dataUrl,
    ...placement,
  }
  items.value.push(item)
  selectedId.value = item.id
  if (withDate.value) appendDateBelow(item, size)
}

function addBoardSignature() {
  if (exporting.value) return
  const image = getBoardImage()
  if (!image) return
  placeSignature(image)
}

function placeSavedSignature(entry: SavedSignature) {
  if (exporting.value) return
  placeSignature({ dataUrl: entry.dataUrl, width: entry.width, height: entry.height })
}

function addDateStamp() {
  if (exporting.value) return
  const size = pageSize.value
  if (!size.width || !size.height) return
  actionError.value = ''
  const image = renderDateStamp(currentStampDate())
  if (!image) {
    actionError.value = t('pdfSignature.dateFailed')
    return
  }
  const dims = dateStampSize(image, size, clamp(size.height * 0.024, 14, 26))
  const offset = currentPageItems.value.filter((item) => item.kind === 'date').length % 6
  const placement = movePlacement(
    { x: (size.width - dims.width) / 2, y: (size.height - dims.height) / 2, ...dims },
    offset * 14,
    offset * 10,
    size.width,
    size.height,
  )
  const item: PlacedSignature = {
    id: makeId(),
    page: pageIndex.value,
    kind: 'date',
    dataUrl: image.dataUrl,
    ...placement,
  }
  items.value.push(item)
  selectedId.value = item.id
}

/* ---------- 预览层拖动、缩放与删除 ---------- */

function itemStyle(item: PlacedSignature) {
  const box = placementToPreview(item, zoom.value)
  return {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  }
}

function findItem(id: string): PlacedSignature | undefined {
  return items.value.find((item) => item.id === id)
}

function releaseCapture(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement | null
  if (target?.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
}

function onItemPointerDown(item: PlacedSignature, event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (exporting.value) return
  event.preventDefault()
  selectedId.value = item.id
  const size = pageSize.value
  if (!size.width || !size.height) return
  const target = event.currentTarget as HTMLElement
  try {
    target.setPointerCapture(event.pointerId)
  } catch {
    // 忽略指针捕获失败
  }
  gesture = {
    mode: 'move',
    id: item.id,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    origin: { x: item.x, y: item.y, width: item.width, height: item.height },
    pageWidth: size.width,
    pageHeight: size.height,
  }
  draggingId.value = item.id
}

function onItemPointerMove(event: PointerEvent) {
  if (!gesture || gesture.mode !== 'move' || event.pointerId !== gesture.pointerId) return
  event.preventDefault()
  const item = findItem(gesture.id)
  if (!item) return
  const dx = (event.clientX - gesture.startX) / zoom.value
  const dy = (event.clientY - gesture.startY) / zoom.value
  const next = movePlacement(gesture.origin, dx, dy, gesture.pageWidth, gesture.pageHeight)
  item.x = next.x
  item.y = next.y
}

function onItemPointerUp(event: PointerEvent) {
  if (!gesture || gesture.mode !== 'move' || event.pointerId !== gesture.pointerId) return
  releaseCapture(event)
  gesture = null
  draggingId.value = null
}

function onHandlePointerDown(item: PlacedSignature, handle: ResizeHandle, event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (exporting.value) return
  event.preventDefault()
  selectedId.value = item.id
  const size = pageSize.value
  if (!size.width || !size.height || !(item.height > 0)) return
  const target = event.currentTarget as HTMLElement
  try {
    target.setPointerCapture(event.pointerId)
  } catch {
    // 忽略指针捕获失败
  }
  gesture = {
    mode: 'resize',
    id: item.id,
    pointerId: event.pointerId,
    handle,
    origin: { x: item.x, y: item.y, width: item.width, height: item.height },
    pageWidth: size.width,
    pageHeight: size.height,
  }
  draggingId.value = item.id
}

function onHandlePointerMove(event: PointerEvent) {
  if (!gesture || gesture.mode !== 'resize' || event.pointerId !== gesture.pointerId) return
  event.preventDefault()
  const item = findItem(gesture.id)
  const overlay = overlayRef.value
  if (!item || !overlay) return
  const rect = overlay.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const pointer = {
    x: ((event.clientX - rect.left) / rect.width) * gesture.pageWidth,
    y: ((event.clientY - rect.top) / rect.height) * gesture.pageHeight,
  }
  const next = resizePlacement(gesture.origin, gesture.handle, pointer, {
    pageWidth: gesture.pageWidth,
    pageHeight: gesture.pageHeight,
    minSize: MIN_SIGNATURE_SIZE,
  })
  item.x = next.x
  item.y = next.y
  item.width = next.width
  item.height = next.height
}

function onHandlePointerUp(event: PointerEvent) {
  if (!gesture || gesture.mode !== 'resize' || event.pointerId !== gesture.pointerId) return
  releaseCapture(event)
  gesture = null
  draggingId.value = null
}

function removeItem(id: string) {
  if (exporting.value) return
  items.value = items.value.filter((item) => item.id !== id)
  if (selectedId.value === id) selectedId.value = null
}

function clearAllItems() {
  if (exporting.value || !items.value.length) return
  items.value = []
  selectedId.value = null
  actionError.value = ''
}

/* ---------- 导出 ---------- */

async function exportPdf() {
  const input = file.value
  if (!input || !items.value.length || exporting.value) return
  exporting.value = true
  actionError.value = ''
  clearResult()
  try {
    const blob = await applyPdfSignatures(
      input,
      items.value.map((item) => ({
        page: item.page,
        dataUrl: item.dataUrl,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
      })),
    )
    resultBlob.value = blob
    resultName.value = `${getBaseName(input.name)}-${t('pdfSignature.nameSuffix')}.pdf`
    resultSize.value = blob.size
  } catch {
    actionError.value = t('pdfSignature.exportFailed')
  } finally {
    exporting.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

watch(
  items,
  () => {
    if (resultBlob.value) clearResult()
  },
  { deep: true },
)

onBeforeUnmount(() => {
  loadToken++
  resetDocument()
})
</script>

<template>
  <div class="space-y-5">
    <DocDropZone v-if="!file" kind="pdf" :disabled="loadingPdf" @files="addFiles" />
    <p v-if="!file && loadError" class="text-sm text-red-700 dark:text-red-400" role="alert">
      {{ loadError }}
    </p>

    <section
      v-if="file"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <FileSignature :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ file.name }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ formatBytes(file.size) }}
            <template v-if="probe && !probe.encrypted">
              · {{ t('doc.pageCount', { n: probe.pages }) }}
            </template>
          </p>
        </div>
        <button type="button" class="clear-btn" :disabled="exporting" @click="clearFile">
          {{ t('doc.clear') }}
        </button>
      </div>

      <p v-if="loadError" class="mt-3 text-sm text-red-700 dark:text-red-400" role="alert">
        {{ loadError }}
      </p>
      <p v-else-if="actionError" class="mt-3 text-sm text-red-700 dark:text-red-400" role="alert">
        {{ actionError }}
      </p>

      <div v-if="!loadError" class="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <!-- 签名来源 -->
        <div class="space-y-4">
          <section
            class="rounded-md border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40"
          >
            <div class="mb-2 flex items-center gap-2">
              <PenLine :size="15" class="text-indigo-500 dark:text-indigo-400" />
              <h2 class="text-sm font-medium text-gray-900 dark:text-gray-100">
                {{ t('pdfSignature.boardTitle') }}
              </h2>
            </div>
            <canvas
              ref="boardCanvasRef"
              :width="BOARD_WIDTH"
              :height="BOARD_HEIGHT"
              class="block h-auto w-full cursor-crosshair touch-none rounded-md border border-gray-200 bg-white dark:border-gray-700"
              :aria-label="t('pdfSignature.boardTitle')"
              @pointerdown="onBoardPointerDown"
              @pointermove="onBoardPointerMove"
              @pointerup="onBoardPointerUp"
              @pointercancel="onBoardPointerUp"
            ></canvas>
            <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              {{ t('pdfSignature.boardHint') }}
            </p>

            <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div
                class="flex items-center gap-2"
                role="group"
                :aria-label="t('pdfSignature.color')"
              >
                <button
                  v-for="swatch in PEN_COLORS"
                  :key="swatch.value"
                  type="button"
                  class="h-5 w-5 rounded-full border-2 transition"
                  :class="
                    penColor === swatch.value
                      ? 'border-indigo-500 ring-2 ring-indigo-500/30 dark:border-indigo-400'
                      : 'border-white shadow-sm dark:border-gray-600'
                  "
                  :style="{ backgroundColor: swatch.value }"
                  :title="t(swatch.labelKey)"
                  :aria-label="t(swatch.labelKey)"
                  :aria-pressed="penColor === swatch.value"
                  @click="penColor = swatch.value"
                ></button>
              </div>
              <label
                class="flex min-w-[120px] flex-1 items-center gap-2 text-xs text-gray-500 dark:text-gray-400"
              >
                <span class="shrink-0">{{ t('pdfSignature.width') }}</span>
                <input
                  v-model.number="penWidth"
                  type="range"
                  min="3"
                  max="14"
                  step="1"
                  class="w-full accent-indigo-600"
                  :aria-label="t('pdfSignature.width')"
                />
              </label>
            </div>

            <div class="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                :class="secondaryBtnClass"
                :disabled="!hasStrokes"
                @click="undoStroke"
              >
                <Undo2 :size="14" />
                {{ t('pdfSignature.undo') }}
              </button>
              <button
                type="button"
                :class="secondaryBtnClass"
                :disabled="!hasStrokes"
                @click="clearBoard"
              >
                <Eraser :size="14" />
                {{ t('pdfSignature.clear') }}
              </button>
              <button type="button" :class="secondaryBtnClass" @click="openImportPicker">
                <ImagePlus :size="14" />
                {{ t('pdfSignature.import') }}
              </button>
              <button
                type="button"
                :class="secondaryBtnClass"
                :disabled="!hasStrokes"
                @click="saveBoardSignature"
              >
                <Save :size="14" />
                {{ t('pdfSignature.save') }}
              </button>
              <input
                ref="importInputRef"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="onImportPicked"
              />
            </div>

            <div class="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                :disabled="!hasStrokes || exporting"
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                @click="addBoardSignature"
              >
                <Plus :size="15" />
                {{ t('pdfSignature.addToPage') }}
              </button>
              <label
                class="flex shrink-0 items-center gap-2 text-xs text-gray-600 dark:text-gray-300"
              >
                <ToggleSwitch v-model="withDate" :disabled="exporting" />
                <span>{{ t('pdfSignature.withDate') }}</span>
              </label>
            </div>

            <div class="mt-3 flex flex-wrap items-end gap-2">
              <label class="min-w-0 flex-1">
                <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
                  {{ t('pdfSignature.dateLabel') }}
                </span>
                <input v-model="stampDate" type="date" :class="dateInputClass" />
              </label>
              <button
                type="button"
                :class="secondaryBtnClass"
                :disabled="exporting"
                @click="addDateStamp"
              >
                <CalendarDays :size="14" />
                {{ t('pdfSignature.addDate') }}
              </button>
            </div>
          </section>

          <section
            class="rounded-md border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40"
          >
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 class="text-sm font-medium text-gray-900 dark:text-gray-100">
                {{ t('pdfSignature.savedTitle') }}
              </h2>
              <span
                v-if="savedSignatures.length"
                class="text-xs tabular-nums text-gray-500 dark:text-gray-400"
              >
                {{ savedSignatures.length }} / {{ MAX_SAVED_SIGNATURES }}
              </span>
            </div>
            <p
              v-if="!savedSignatures.length"
              class="text-xs leading-5 text-gray-500 dark:text-gray-400"
            >
              {{ t('pdfSignature.savedEmpty') }}
            </p>
            <template v-else>
              <ul class="grid grid-cols-3 gap-2">
                <li v-for="entry in savedSignatures" :key="entry.id" class="relative">
                  <button
                    type="button"
                    class="block w-full rounded-md border border-gray-200 bg-white p-1 transition hover:border-indigo-400 hover:shadow-sm disabled:opacity-50 dark:border-gray-700"
                    :disabled="exporting"
                    :title="t('pdfSignature.addToPage')"
                    :aria-label="t('pdfSignature.addToPage')"
                    @click="placeSavedSignature(entry)"
                  >
                    <img
                      :src="entry.dataUrl"
                      alt=""
                      class="pointer-events-none h-11 w-full object-contain"
                      draggable="false"
                    />
                  </button>
                  <button
                    type="button"
                    class="absolute -top-1.5 -right-1.5 rounded-full bg-gray-700 p-0.5 text-white transition hover:bg-red-600"
                    :aria-label="t('pdfSignature.removeSaved')"
                    :title="t('pdfSignature.removeSaved')"
                    @click="removeSavedSignature(entry.id)"
                  >
                    <X :size="11" />
                  </button>
                </li>
              </ul>
            </template>
          </section>
        </div>

        <!-- 页面预览与导出 -->
        <div class="min-w-0 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1">
              <button
                type="button"
                :class="iconBtnClass"
                :disabled="pageIndex <= 0"
                :aria-label="t('doc.prevPage')"
                :title="t('doc.prevPage')"
                @click="changePage(-1)"
              >
                <ChevronLeft :size="17" />
              </button>
              <span
                class="min-w-[72px] text-center text-sm font-medium tabular-nums text-gray-700 dark:text-gray-300"
              >
                {{ pageIndex + 1 }} / {{ pageCount }}
              </span>
              <button
                type="button"
                :class="iconBtnClass"
                :disabled="pageIndex >= pageCount - 1"
                :aria-label="t('doc.nextPage')"
                :title="t('doc.nextPage')"
                @click="changePage(1)"
              >
                <ChevronRight :size="17" />
              </button>
            </div>
            <div class="flex items-center gap-1">
              <button
                type="button"
                :class="iconBtnClass"
                :disabled="zoom <= ZOOM_MIN + 0.001"
                :aria-label="t('pdfSignature.zoomOut')"
                :title="t('pdfSignature.zoomOut')"
                @click="zoomOut"
              >
                <ZoomOut :size="17" />
              </button>
              <button
                type="button"
                class="min-w-[52px] rounded-md px-2 py-1 text-xs font-medium tabular-nums text-gray-600 transition hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
                :title="t('pdfSignature.fitWidth')"
                @click="fitWidth"
              >
                {{ Math.round(zoom * 100) }}%
              </button>
              <button
                type="button"
                :class="iconBtnClass"
                :disabled="zoom >= ZOOM_MAX - 0.001"
                :aria-label="t('pdfSignature.zoomIn')"
                :title="t('pdfSignature.zoomIn')"
                @click="zoomIn"
              >
                <ZoomIn :size="17" />
              </button>
            </div>
          </div>

          <div
            ref="previewBodyRef"
            class="relative max-h-[70vh] min-h-[320px] overflow-auto rounded-md border border-gray-200 bg-gray-100 p-8 dark:border-gray-800 dark:bg-gray-800/60"
          >
            <p
              v-if="previewError"
              class="py-24 text-center text-sm text-red-700 dark:text-red-400"
              role="alert"
            >
              {{ previewError }}
            </p>
            <div v-else class="relative mx-auto" :style="pageStyle">
              <canvas
                ref="canvasRef"
                class="block rounded-md bg-white shadow-sm"
                :style="pageStyle"
              ></canvas>
              <div ref="overlayRef" class="absolute inset-0" @pointerdown.self="selectedId = null">
                <div
                  v-for="item in currentPageItems"
                  :key="item.id"
                  class="absolute cursor-move touch-none select-none"
                  :class="item.id === draggingId ? 'z-10' : undefined"
                  :style="itemStyle(item)"
                  @pointerdown="onItemPointerDown(item, $event)"
                  @pointermove="onItemPointerMove"
                  @pointerup="onItemPointerUp"
                  @pointercancel="onItemPointerUp"
                >
                  <img
                    :src="item.dataUrl"
                    alt=""
                    class="pointer-events-none h-full w-full object-contain select-none"
                    draggable="false"
                  />
                  <template v-if="item.id === selectedId">
                    <div
                      class="pointer-events-none absolute -inset-px rounded-sm ring-2 ring-indigo-500"
                    ></div>
                    <button
                      type="button"
                      class="absolute -top-8 right-0 inline-flex h-6 w-6 items-center justify-center rounded-full bg-gray-800 text-white shadow transition hover:bg-red-600 dark:bg-gray-200 dark:text-gray-900 dark:hover:bg-red-500 dark:hover:text-white"
                      :aria-label="t('pdfSignature.deleteItem')"
                      :title="t('pdfSignature.deleteItem')"
                      @pointerdown.stop
                      @click.stop="removeItem(item.id)"
                    >
                      <X :size="13" />
                    </button>
                    <span
                      v-for="handle in RESIZE_HANDLES"
                      :key="handle"
                      class="absolute h-3.5 w-3.5 touch-none rounded-sm border-2 border-white bg-indigo-600 shadow dark:border-gray-900"
                      :class="HANDLE_CLASSES[handle]"
                      aria-hidden="true"
                      @pointerdown.stop.prevent="onHandlePointerDown(item, handle, $event)"
                      @pointermove="onHandlePointerMove"
                      @pointerup="onHandlePointerUp"
                      @pointercancel="onHandlePointerUp"
                    ></span>
                  </template>
                </div>
              </div>
            </div>
            <div
              v-if="rendering"
              class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-gray-100/70 dark:bg-gray-800/70"
            >
              <div class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                <LoaderCircle :size="16" class="animate-spin" />
                {{ t('pdfSignature.rendering') }}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('pdfSignature.pageItems', { n: pageItemCount }) }} ·
                {{ t('pdfSignature.totalItems', { n: items.length }) }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="items.length"
                type="button"
                class="clear-btn"
                :disabled="exporting"
                @click="clearAllItems"
              >
                {{ t('pdfSignature.clearAll') }}
              </button>
              <button
                type="button"
                :disabled="!items.length || exporting"
                class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                @click="exportPdf"
              >
                <LoaderCircle v-if="exporting" :size="14" class="animate-spin" />
                <Download v-else :size="14" />
                {{ exporting ? t('pdfSignature.exporting') : t('pdfSignature.export') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section
      v-if="resultBlob && !exporting"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('pdfSignature.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultSize) }}
      </p>
      <div class="mt-4 flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('pdfSignature.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
