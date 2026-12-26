<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import {
  Download,
  Eraser,
  Eye,
  LoaderCircle,
  Maximize,
  Redo2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  useHandoffTarget,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getBaseName } from '@/utils/format'
import { canvasToBlob, isImageFile, loadImageElement } from '@/utils/imageProcessing'
import { clearMask, cloneMask, strokeMask } from '@/utils/brushMask'
import { SnapshotHistory, snapshotChangedPixels } from '@/utils/editHistory'
import { LatestTask } from '@/utils/latestTask'
import { hasMaskedPixels } from '@/utils/inpaint'
import {
  disposeInpaintWorker,
  InpaintCancelledError,
  startInpaint,
  type InpaintJob,
} from '@/utils/inpaintClient'

const { t } = useI18n()

type ToolMode = 'brush' | 'eraser' | 'pan'
type OutputMime = 'image/png' | 'image/jpeg' | 'image/webp'
type Pixels = Uint8ClampedArray<ArrayBuffer>

interface Point {
  x: number
  y: number
}

interface EditSnapshot {
  base: Pixels | null
  mask: Uint8Array | null
}

const MAX_SIDE = 4096
const BRUSH_MIN = 2
const BRUSH_MAX = 240
const RADIUS_MIN = 2
const RADIUS_MAX = 10
const MASK_COLOR = '#f43f5e'

const rootRef = ref<HTMLElement | null>(null)
const viewportRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const file = ref<File | null>(null)
const imageWidth = ref(0)
const imageHeight = ref(0)
const scaledNote = ref('')
const tool = ref<ToolMode>('brush')
const brushSize = ref(40)
const inpaintRadius = ref(5)
const outputFormat = ref<OutputMime>('image/png')
const quality = ref(0.92)
const isProcessing = ref(false)
const progress = ref(0)
const compareOriginal = ref(false)
const errorText = ref('')
const hasMask = ref(false)
const canUndo = ref(false)
const canRedo = ref(false)
const zoomLabel = ref(100)
const isPanning = ref(false)
const spaceHeld = ref(false)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

/** 结果编码任务：撤销 / 重做后要等最新一次编码完成才能下载或发送 */
const encoder = new LatestTask()

const history = new SnapshotHistory<EditSnapshot>({
  maxEntries: 40,
  maxBytes: 160 * 1024 * 1024,
  sizeOf: (snapshot) => (snapshot.base?.byteLength ?? 0) + (snapshot.mask?.byteLength ?? 0),
})

let basePixels: Pixels | null = null
let mask: Uint8Array | null = null
let originalCanvas: HTMLCanvasElement | null = null
let baseCanvas: HTMLCanvasElement | null = null
let baseCtx: CanvasRenderingContext2D | null = null
let maskCanvas: HTMLCanvasElement | null = null
let maskCtx: CanvasRenderingContext2D | null = null
let activeJob: InpaintJob | null = null

let view = { zoom: 1, offsetX: 0, offsetY: 0 }
let fitScale = 1
let hasFit = false
let renderQueued = false
let renderRaf = 0
let pointer = { x: 0, y: 0, inside: false }
let strokeState: {
  pointerId: number
  last: Point
  before: Uint8Array
  changed: boolean
  erase: boolean
} | null = null
let panState: { pointerId: number; startX: number; startY: number; originX: number; originY: number } | null =
  null
let resizeObserver: ResizeObserver | null = null
let resultToken = 0
let encodeTimer: ReturnType<typeof setTimeout> | null = null

const toolOptions = computed(() => [
  { value: 'brush' as const, label: t('inpaint.brush') },
  { value: 'eraser' as const, label: t('inpaint.eraser') },
  { value: 'pan' as const, label: t('inpaint.pan') },
])

const formatOptions = computed(() => [
  { value: 'image/png' as const, label: 'PNG' },
  { value: 'image/jpeg' as const, label: 'JPG' },
  { value: 'image/webp' as const, label: 'WebP' },
])

const qualityPercent = computed({
  get: () => Math.round(quality.value * 100),
  set: (value: number) => {
    quality.value = clamp(value, 50, 100) / 100
  },
})

const isLossy = computed(() => outputFormat.value !== 'image/png')

const metaText = computed(() => {
  if (!file.value) return ''
  return `${file.value.name} · ${imageWidth.value}×${imageHeight.value} · ${formatBytes(file.value.size)}`
})

const cursorClass = computed(() => {
  if (!file.value) return ''
  if (isProcessing.value) return 'cursor-default'
  if (isPanning.value) return 'cursor-grabbing'
  if (tool.value === 'pan' || spaceHeld.value) return 'cursor-grab'
  if (compareOriginal.value) return 'cursor-default'
  return 'cursor-none'
})

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function refreshHistoryFlags() {
  canUndo.value = history.canUndo
  canRedo.value = history.canRedo
}

function clearResult() {
  resultToken++
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function resetState() {
  if (activeJob) {
    const job = activeJob
    activeJob = null
    job.cancel()
  }
  isProcessing.value = false
  progress.value = 0
  if (encodeTimer) {
    clearTimeout(encodeTimer)
    encodeTimer = null
  }
  clearResult()
  history.clear()
  refreshHistoryFlags()
  hasMask.value = false
  basePixels = null
  mask = null
  originalCanvas = null
  baseCanvas = null
  baseCtx = null
  maskCanvas = null
  maskCtx = null
  strokeState = null
  panState = null
  isPanning.value = false
  spaceHeld.value = false
  compareOriginal.value = false
  hasFit = false
  scaledNote.value = ''
  errorText.value = ''
}

function clearFile() {
  resetState()
  file.value = null
  imageWidth.value = 0
  imageHeight.value = 0
  scheduleRender()
}

function onDropFiles(files: FileList) {
  if (!isProcessing.value) void addFiles(files)
}

function makeCanvas(width: number, height: number, readFrequently = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', readFrequently ? { willReadFrequently: true } : undefined)
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE')
  return { canvas, ctx }
}

async function addFiles(files: FileList | File[]) {
  const input = Array.from(files)[0]
  if (!input) return
  if (isProcessing.value) return
  if (!isImageFile(input)) {
    errorText.value = t('inpaint.unsupported')
    return
  }
  const url = URL.createObjectURL(input)
  try {
    const img = await loadImageElement(url)
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('EMPTY_IMAGE')
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))

    const scratch = makeCanvas(width, height, true)
    scratch.ctx.imageSmoothingEnabled = true
    scratch.ctx.imageSmoothingQuality = 'high'
    scratch.ctx.drawImage(img, 0, 0, width, height)
    const imageData = scratch.ctx.getImageData(0, 0, width, height)

    const nextBase = new Uint8ClampedArray(imageData.data) as Pixels
    const nextMask = new Uint8Array(width * height)
    const nextOriginalCanvas = makeCanvas(width, height)
    nextOriginalCanvas.ctx.putImageData(imageData, 0, 0)
    const nextBaseCanvas = makeCanvas(width, height, true)
    nextBaseCanvas.ctx.putImageData(new ImageData(nextBase, width, height), 0, 0)
    const nextMaskCanvas = makeCanvas(width, height)

    resetState()
    basePixels = nextBase
    mask = nextMask
    originalCanvas = nextOriginalCanvas.canvas
    baseCanvas = nextBaseCanvas.canvas
    baseCtx = nextBaseCanvas.ctx
    maskCanvas = nextMaskCanvas.canvas
    maskCtx = nextMaskCanvas.ctx

    file.value = input
    imageWidth.value = width
    imageHeight.value = height
    scaledNote.value = scale < 1 ? t('inpaint.scaled', { width, height }) : ''
    brushSize.value = clamp(Math.round(Math.max(width, height) / 40), 12, 80)
    tool.value = 'brush'
    await nextTick()
    fitToView()
    scheduleRender()
  } catch {
    errorText.value = t('inpaint.loadFailed')
  } finally {
    URL.revokeObjectURL(url)
  }
}

defineExpose({ addFiles })

useHandoffTarget('image/inpaint', (payload) => addFiles(payload.files))

function viewportSize() {
  const el = viewportRef.value
  return el ? { width: el.clientWidth, height: el.clientHeight } : { width: 0, height: 0 }
}

function fitToView() {
  const { width: viewWidth, height: viewHeight } = viewportSize()
  if (!viewWidth || !viewHeight || !imageWidth.value || !imageHeight.value) return
  const baseScale = Math.min(viewWidth / imageWidth.value, viewHeight / imageHeight.value) * 0.94
  fitScale = baseScale
  const zoom = Math.min(baseScale, 8)
  view = {
    zoom,
    offsetX: (viewWidth - imageWidth.value * zoom) / 2,
    offsetY: (viewHeight - imageHeight.value * zoom) / 2,
  }
  hasFit = true
  zoomLabel.value = Math.round(zoom * 100)
  scheduleRender()
}

function onViewportResize() {
  const { width, height } = viewportSize()
  if (!width || !height) return
  if (!hasFit && file.value) fitToView()
  else scheduleRender()
}

function scheduleRender() {
  if (renderQueued) return
  renderQueued = true
  renderRaf = requestAnimationFrame(() => {
    renderQueued = false
    render()
  })
}

function render() {
  const canvas = canvasRef.value
  const container = viewportRef.value
  if (!canvas || !container) return
  const cssWidth = container.clientWidth
  const cssHeight = container.clientHeight
  if (!cssWidth || !cssHeight) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const backingWidth = Math.max(1, Math.round(cssWidth * dpr))
  const backingHeight = Math.max(1, Math.round(cssHeight * dpr))
  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth
    canvas.height = backingHeight
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssWidth, cssHeight)

  const source = compareOriginal.value ? originalCanvas : baseCanvas
  if (!source) return
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.save()
  ctx.translate(view.offsetX, view.offsetY)
  ctx.scale(view.zoom, view.zoom)
  ctx.drawImage(source, 0, 0)
  if (!compareOriginal.value && maskCanvas) {
    ctx.globalAlpha = 0.55
    ctx.drawImage(maskCanvas, 0, 0)
    ctx.globalAlpha = 1
  }
  ctx.restore()

  const showCursor =
    pointer.inside &&
    !compareOriginal.value &&
    !isProcessing.value &&
    !spaceHeld.value &&
    tool.value !== 'pan'
  if (showCursor) {
    const radius = Math.max(2, (brushSize.value / 2) * view.zoom)
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, radius, 0, Math.PI * 2)
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, radius, 0, Math.PI * 2)
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.stroke()
  }
}

function canvasPoint(event: PointerEvent | WheelEvent): Point {
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function toImagePoint(point: Point): Point {
  return { x: (point.x - view.offsetX) / view.zoom, y: (point.y - view.offsetY) / view.zoom }
}

function zoomAt(point: Point, factor: number) {
  const minZoom = Math.max(0.01, fitScale * 0.25)
  const maxZoom = Math.max(16, fitScale * 16)
  const nextZoom = clamp(view.zoom * factor, minZoom, maxZoom)
  if (nextZoom === view.zoom) return
  const imageX = (point.x - view.offsetX) / view.zoom
  const imageY = (point.y - view.offsetY) / view.zoom
  view.zoom = nextZoom
  view.offsetX = point.x - imageX * nextZoom
  view.offsetY = point.y - imageY * nextZoom
  zoomLabel.value = Math.round(nextZoom * 100)
  scheduleRender()
}

function zoomBy(factor: number) {
  const { width, height } = viewportSize()
  zoomAt({ x: width / 2, y: height / 2 }, factor)
}

function onWheel(event: WheelEvent) {
  if (!file.value) return
  zoomAt(canvasPoint(event), Math.exp(-event.deltaY * 0.0015))
}

function drawMaskDot(point: Point, erase: boolean) {
  const ctx = maskCtx
  if (!ctx) return
  ctx.save()
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  ctx.fillStyle = MASK_COLOR
  ctx.beginPath()
  ctx.arc(point.x, point.y, Math.max(0.5, brushSize.value / 2), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawMaskSegment(from: Point, to: Point, erase: boolean) {
  const ctx = maskCtx
  if (!ctx) return
  ctx.save()
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  ctx.strokeStyle = MASK_COLOR
  ctx.lineWidth = brushSize.value
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(to.x, to.y)
  ctx.stroke()
  ctx.restore()
}

function syncMaskCanvas() {
  if (!maskCanvas || !maskCtx || !mask) return
  const width = imageWidth.value
  const height = imageHeight.value
  const image = maskCtx.createImageData(width, height)
  const data = image.data
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (!mask[i]) continue
    data[p] = 244
    data[p + 1] = 63
    data[p + 2] = 94
    data[p + 3] = 255
  }
  maskCtx.putImageData(image, 0, 0)
}

function onPointerDown(event: PointerEvent) {
  if (!file.value || !canvasRef.value) return
  if (strokeState || panState) return
  const point = canvasPoint(event)
  pointer = { x: point.x, y: point.y, inside: true }
  if (compareOriginal.value || isProcessing.value) return
  if (event.button !== 0 && event.button !== 1) return
  const wantPan = tool.value === 'pan' || spaceHeld.value || event.button === 1
  event.preventDefault()
  canvasRef.value.setPointerCapture(event.pointerId)
  if (wantPan) {
    panState = {
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      originX: view.offsetX,
      originY: view.offsetY,
    }
    isPanning.value = true
    return
  }
  if (event.button !== 0 || !mask) return
  const erase = tool.value === 'eraser'
  const imagePoint = toImagePoint(point)
  strokeState = {
    pointerId: event.pointerId,
    last: imagePoint,
    before: cloneMask(mask),
    changed: false,
    erase,
  }
  if (
    strokeMask(
      mask,
      imageWidth.value,
      imageHeight.value,
      imagePoint,
      imagePoint,
      brushSize.value,
      erase,
    )
  ) {
    strokeState.changed = true
  }
  drawMaskDot(imagePoint, erase)
  scheduleRender()
}

function onPointerMove(event: PointerEvent) {
  if (!file.value) return
  const point = canvasPoint(event)
  pointer = { x: point.x, y: point.y, inside: true }
  if (panState && panState.pointerId === event.pointerId) {
    view.offsetX = panState.originX + (point.x - panState.startX)
    view.offsetY = panState.originY + (point.y - panState.startY)
    scheduleRender()
    return
  }
  if (strokeState && strokeState.pointerId === event.pointerId && mask) {
    const imagePoint = toImagePoint(point)
    const last = strokeState.last
    if (
      strokeMask(
        mask,
        imageWidth.value,
        imageHeight.value,
        last,
        imagePoint,
        brushSize.value,
        strokeState.erase,
      )
    ) {
      strokeState.changed = true
    }
    drawMaskSegment(last, imagePoint, strokeState.erase)
    strokeState.last = imagePoint
    scheduleRender()
    return
  }
  scheduleRender()
}

function endPointer(event: PointerEvent) {
  if (panState && panState.pointerId === event.pointerId) {
    panState = null
    isPanning.value = false
  }
  if (strokeState && strokeState.pointerId === event.pointerId) {
    const state = strokeState
    strokeState = null
    if (state.changed && mask) {
      history.push({ base: null, mask: state.before })
      refreshHistoryFlags()
      hasMask.value = hasMaskedPixels(mask)
    }
  }
  try {
    canvasRef.value?.releasePointerCapture(event.pointerId)
  } catch {
    // 指针可能已释放
  }
  scheduleRender()
}

function onPointerLeave() {
  pointer.inside = false
  scheduleRender()
}

function onCompareDown(event: PointerEvent) {
  if (!file.value) return
  try {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    // 忽略不支持指针捕获的情况
  }
  compareOriginal.value = true
  scheduleRender()
}

function onCompareKeyDown() {
  if (!file.value) return
  compareOriginal.value = true
  scheduleRender()
}

function stopCompare() {
  if (!compareOriginal.value) return
  compareOriginal.value = false
  scheduleRender()
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (event.code !== 'Space' || event.repeat) return
  const root = rootRef.value
  const visible = root ? (root.checkVisibility?.() ?? root.offsetParent !== null) : false
  if (!visible || !file.value || isProcessing.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('input, textarea, select, button, [contenteditable="true"]')) return
  event.preventDefault()
  spaceHeld.value = true
  scheduleRender()
}

function onWindowKeyUp(event: KeyboardEvent) {
  if (event.code !== 'Space' || !spaceHeld.value) return
  spaceHeld.value = false
  scheduleRender()
}

function onWindowBlur() {
  spaceHeld.value = false
  stopCompare()
}

function pushMaskHistory(before: Uint8Array) {
  history.push({ base: null, mask: before })
  refreshHistoryFlags()
  hasMask.value = mask ? hasMaskedPixels(mask) : false
}

function clearMaskAction() {
  if (!mask || !maskCtx || isProcessing.value) return
  if (!hasMaskedPixels(mask)) return
  const before = cloneMask(mask)
  clearMask(mask)
  maskCtx.clearRect(0, 0, imageWidth.value, imageHeight.value)
  pushMaskHistory(before)
  scheduleRender()
}

function restoreSnapshot(snapshot: EditSnapshot) {
  if (!mask || !baseCtx) return
  if (snapshot.mask) {
    mask.set(snapshot.mask)
    syncMaskCanvas()
    hasMask.value = hasMaskedPixels(mask)
  }
  if (snapshotChangedPixels(snapshot) && snapshot.base) {
    basePixels = snapshot.base
    baseCtx.putImageData(
      new ImageData(snapshot.base, imageWidth.value, imageHeight.value),
      0,
      0,
    )
    // 撤销 / 重做带像素快照时重新编码，保证结果区与「发送到…」始终可用
    void encodeResult()
  }
  scheduleRender()
}

function undo() {
  if (isProcessing.value || !mask || !basePixels) return
  const top = history.peekUndo()
  if (!top) return
  const current: EditSnapshot = top.base
    ? { base: basePixels.slice() as Pixels, mask: cloneMask(mask) }
    : { base: null, mask: cloneMask(mask) }
  const restored = history.undo(current)
  if (restored) restoreSnapshot(restored)
  refreshHistoryFlags()
}

function redo() {
  if (isProcessing.value || !mask || !basePixels) return
  const top = history.peekRedo()
  if (!top) return
  const current: EditSnapshot = top.base
    ? { base: basePixels.slice() as Pixels, mask: cloneMask(mask) }
    : { base: null, mask: cloneMask(mask) }
  const restored = history.redo(current)
  if (restored) restoreSnapshot(restored)
  refreshHistoryFlags()
}

function formatExt(mime: OutputMime): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  return 'png'
}

async function encodeCanvas(canvas: HTMLCanvasElement, mime: OutputMime, q: number): Promise<Blob> {
  if (mime === 'image/jpeg') {
    const flat = document.createElement('canvas')
    flat.width = canvas.width
    flat.height = canvas.height
    const ctx = flat.getContext('2d')
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, flat.width, flat.height)
    ctx.drawImage(canvas, 0, 0)
    return canvasToBlob(flat, mime, q)
  }
  return canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : q)
}

async function encodeCurrentResult() {
  if (!baseCanvas || !file.value) return
  const token = ++resultToken
  const mime = outputFormat.value
  try {
    const blob = await encodeCanvas(baseCanvas, mime, quality.value)
    if (token !== resultToken) return
    if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(file.value.name)}-消除.${formatExt(mime)}`
    resultSize.value = blob.size
  } catch {
    if (token === resultToken) errorText.value = t('inpaint.failed')
  }
}

function encodeResult(): Promise<void> {
  return encoder.track(encodeCurrentResult())
}

/** 等待最新一次结果编码完成，避免撤销后拿到旧图 */
async function ensureResultReady(): Promise<boolean> {
  await encoder.wait()
  return !!resultBlob.value
}

async function applyInpaint() {
  if (!file.value || !basePixels || !mask || isProcessing.value) return
  if (!hasMaskedPixels(mask)) return
  isProcessing.value = true
  progress.value = 0
  errorText.value = ''
  const width = imageWidth.value
  const height = imageHeight.value
  const job = startInpaint(
    basePixels,
    width,
    height,
    mask,
    Math.round(inpaintRadius.value),
    (value) => {
      if (activeJob === job) progress.value = value
    },
  )
  activeJob = job
  try {
    const result = await job.promise
    if (activeJob !== job) return
    const previousBase = basePixels
    const previousMask = cloneMask(mask)
    history.push({ base: previousBase.slice() as Pixels, mask: previousMask })
    basePixels = result as Pixels
    baseCtx?.putImageData(new ImageData(basePixels, width, height), 0, 0)
    clearMask(mask)
    maskCtx?.clearRect(0, 0, width, height)
    hasMask.value = false
    refreshHistoryFlags()
    scheduleRender()
    await encodeResult()
  } catch (error) {
    if (activeJob === job && !(error instanceof InpaintCancelledError)) {
      errorText.value = t('inpaint.failed')
    }
  } finally {
    if (activeJob === job) {
      activeJob = null
      isProcessing.value = false
      progress.value = 0
    }
  }
}

function cancelInpaint() {
  activeJob?.cancel()
}

async function download() {
  if (!(await ensureResultReady()) || !resultBlob.value) return
  saveAs(resultBlob.value, resultName.value)
}

const handoffMeta: HandoffMeta = { kind: 'image', count: 1 }

const buildHandoff = createBlobHandoffBuilder(
  'image',
  async () => {
    if (!(await ensureResultReady())) return null
    return resultBlob.value
  },
  { name: () => resultName.value },
)

watch([outputFormat, quality], () => {
  if (!resultUrl.value) return
  if (encodeTimer) clearTimeout(encodeTimer)
  encodeTimer = setTimeout(() => {
    encodeTimer = null
    if (resultUrl.value && !isProcessing.value) void encodeResult()
  }, 180)
})

watch(viewportRef, (el, prev) => {
  if (prev) resizeObserver?.unobserve(prev)
  if (el) resizeObserver?.observe(el)
})

onMounted(() => {
  window.addEventListener('keydown', onWindowKeyDown)
  window.addEventListener('keyup', onWindowKeyUp)
  window.addEventListener('blur', onWindowBlur)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => onViewportResize())
    if (viewportRef.value) resizeObserver.observe(viewportRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeyDown)
  window.removeEventListener('keyup', onWindowKeyUp)
  window.removeEventListener('blur', onWindowBlur)
  resizeObserver?.disconnect()
  resizeObserver = null
  if (renderQueued) cancelAnimationFrame(renderRaf)
  if (encodeTimer) clearTimeout(encodeTimer)
  if (activeJob) {
    const job = activeJob
    activeJob = null
    job.cancel()
  }
  disposeInpaintWorker()
  clearResult()
  history.clear()
  basePixels = null
  mask = null
})
</script>

<template>
  <div ref="rootRef" class="space-y-5">
    <DropZone
      v-if="!file"
      accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif"
      drag-key="inpaint.upload"
      hint-key="inpaint.uploadHint"
      @files="onDropFiles"
    />

    <section
      v-else
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ metaText }}
          </p>
          <p v-if="scaledNote" class="text-xs text-gray-500 dark:text-gray-400">
            {{ scaledNote }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="isProcessing"
          @click="clearFile"
        >
          {{ t('inpaint.change') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div class="min-w-0">
          <div class="mb-2 flex flex-wrap items-center gap-1">
            <button
              type="button"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :disabled="!canUndo || isProcessing"
              :aria-label="t('inpaint.undo')"
              :title="t('inpaint.undo')"
              @click="undo"
            >
              <Undo2 :size="16" />
            </button>
            <button
              type="button"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :disabled="!canRedo || isProcessing"
              :aria-label="t('inpaint.redo')"
              :title="t('inpaint.redo')"
              @click="redo"
            >
              <Redo2 :size="16" />
            </button>
            <button
              type="button"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :disabled="!hasMask || isProcessing"
              :aria-label="t('inpaint.clearMask')"
              :title="t('inpaint.clearMask')"
              @click="clearMaskAction"
            >
              <Trash2 :size="16" />
            </button>

            <div class="ml-auto flex items-center gap-1">
              <button
                type="button"
                class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('inpaint.zoomOut')"
                :title="t('inpaint.zoomOut')"
                @click="zoomBy(0.8)"
              >
                <ZoomOut :size="16" />
              </button>
              <span class="min-w-12 text-center text-xs tabular-nums text-gray-500 dark:text-gray-400">
                {{ zoomLabel }}%
              </span>
              <button
                type="button"
                class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('inpaint.zoomIn')"
                :title="t('inpaint.zoomIn')"
                @click="zoomBy(1.25)"
              >
                <ZoomIn :size="16" />
              </button>
              <button
                type="button"
                class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('inpaint.fit')"
                :title="t('inpaint.fit')"
                @click="fitToView"
              >
                <Maximize :size="16" />
              </button>
              <button
                type="button"
                class="ml-1 inline-flex touch-none items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition select-none"
                :class="
                  compareOriginal
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800'
                "
                :title="t('inpaint.compareHint')"
                @pointerdown.prevent="onCompareDown"
                @pointerup="stopCompare"
                @pointercancel="stopCompare"
                @lostpointercapture="stopCompare"
                @keydown.space.prevent="onCompareKeyDown"
                @keyup.space.prevent="stopCompare"
                @blur="stopCompare"
                @click.prevent
                @contextmenu.prevent
              >
                <Eye :size="14" />
                <span class="hidden sm:inline">{{ t('inpaint.compare') }}</span>
              </button>
            </div>
          </div>

          <div
            ref="viewportRef"
            class="relative h-[360px] overflow-hidden rounded-md bg-gray-950 sm:h-[460px]"
          >
            <canvas
              ref="canvasRef"
              class="block h-full w-full touch-none select-none"
              :class="cursorClass"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="endPointer"
              @pointercancel="endPointer"
              @pointerleave="onPointerLeave"
              @wheel.prevent="onWheel"
              @contextmenu.prevent
            ></canvas>
            <span
              v-if="compareOriginal"
              class="pointer-events-none absolute left-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium text-white"
            >
              {{ t('inpaint.original') }}
            </span>
          </div>
          <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ t('inpaint.hint') }}</p>
        </div>

        <div class="space-y-4">
          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('inpaint.mode') }}
            </p>
            <SegmentedControl
              v-model="tool"
              :options="toolOptions"
              :disabled="isProcessing"
            />
          </div>

          <label class="block">
            <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('inpaint.brushSize') }}
              <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                {{ brushSize }} px
              </span>
            </span>
            <input
              v-model.number="brushSize"
              type="range"
              :min="BRUSH_MIN"
              :max="BRUSH_MAX"
              step="1"
              :disabled="isProcessing"
              class="w-full accent-indigo-600"
            />
          </label>

          <label class="block">
            <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('inpaint.radius') }}
              <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                {{ inpaintRadius }} px
              </span>
            </span>
            <input
              v-model.number="inpaintRadius"
              type="range"
              :min="RADIUS_MIN"
              :max="RADIUS_MAX"
              step="1"
              :disabled="isProcessing"
              class="w-full accent-indigo-600"
            />
            <span class="mt-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('inpaint.radiusHint') }}
            </span>
          </label>

          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('inpaint.format') }}
            </p>
            <SegmentedControl
              v-model="outputFormat"
              :options="formatOptions"
              :disabled="isProcessing"
            />
            <label v-if="isLossy" class="mt-3 block">
              <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('inpaint.quality') }}
                <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                  {{ qualityPercent }}%
                </span>
              </span>
              <input
                v-model.number="qualityPercent"
                type="range"
                min="50"
                max="100"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600"
              />
            </label>
          </div>

          <div class="space-y-2">
            <button
              type="button"
              :disabled="!hasMask || isProcessing"
              class="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="applyInpaint"
            >
              <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
              <Eraser v-else :size="14" />
              {{
                isProcessing
                  ? `${t('inpaint.processing')} ${Math.round(progress * 100)}%`
                  : t('inpaint.apply')
              }}
            </button>
            <button
              v-if="isProcessing"
              type="button"
              class="clear-btn w-full"
              @click="cancelInpaint"
            >
              {{ t('inpaint.cancel') }}
            </button>
          </div>
        </div>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('inpaint.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <div class="mt-3 flex min-h-[160px] items-center justify-center overflow-hidden rounded-md bg-gray-950">
        <img :src="resultUrl" alt="" class="max-h-[420px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ imageWidth }}×{{ imageHeight }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <HandoffMenu source="image/inpaint" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('inpaint.download') }}
          </button>
        </div>
      </div>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
