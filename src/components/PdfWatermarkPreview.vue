<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { drawTextWatermark, type TextWatermarkOptions } from '@/utils/watermark'
import type { PDFDocumentProxy } from '@/utils/pdfPreview'

const props = withDefaults(
  defineProps<{
    src: string
    pageCount?: number
    options: TextWatermarkOptions
  }>(),
  { pageCount: 0 },
)

const { t } = useI18n()
const bodyRef = ref<HTMLElement | null>(null)
const stageRef = ref<HTMLElement | null>(null)
const pageCanvasRef = ref<HTMLCanvasElement | null>(null)
const overlayCanvasRef = ref<HTMLCanvasElement | null>(null)
const loading = ref(true)
const error = ref('')
const pageIndex = ref(0)
const totalPages = ref(props.pageCount)

let pdf: PDFDocumentProxy | null = null
let version = 0
let displayScale = 1
let resizeTimer: ReturnType<typeof setTimeout> | null = null
let resizeObserver: ResizeObserver | null = null

async function load() {
  const current = ++version
  loading.value = true
  error.value = ''
  try {
    const { pdfjs } = await import('@/utils/pdfPreview')
    pdf?.destroy()
    const response = await fetch(props.src)
    const data = new Uint8Array(await response.arrayBuffer())
    pdf = await pdfjs.getDocument({ data }).promise
    if (current !== version) {
      pdf.destroy()
      return
    }
    totalPages.value = pdf.numPages
    pageIndex.value = 0
    await nextTick()
    await renderPage(current)
  } catch {
    if (current === version) error.value = t('doc.previewError')
  } finally {
    if (current === version) loading.value = false
  }
}

async function renderPage(current?: number) {
  if (!pdf) return
  const token = current ?? ++version
  const body = bodyRef.value
  const pageCanvas = pageCanvasRef.value
  const overlay = overlayCanvasRef.value
  if (!body || !pageCanvas || !overlay || !pdf) return
  try {
    const page = await pdf.getPage(pageIndex.value + 1)
    if (token !== version) return
    const base = page.getViewport({ scale: 1 })
    const availableWidth = Math.max(240, body.clientWidth - 32)
    // 按 PDF 原始比例预览（1pt = 1px），让字号输入与预览显示一致
    const scale = Math.min(1, availableWidth / base.width)
    const viewport = page.getViewport({ scale })
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pixelWidth = Math.max(1, Math.floor(viewport.width * dpr))
    const pixelHeight = Math.max(1, Math.floor(viewport.height * dpr))
    pageCanvas.width = pixelWidth
    pageCanvas.height = pixelHeight
    pageCanvas.style.width = `${viewport.width}px`
    pageCanvas.style.height = `${viewport.height}px`
    overlay.width = pixelWidth
    overlay.height = pixelHeight
    overlay.style.width = `${viewport.width}px`
    overlay.style.height = `${viewport.height}px`
    if (stageRef.value) {
      stageRef.value.style.width = `${viewport.width}px`
      stageRef.value.style.height = `${viewport.height}px`
    }
    const ctx = pageCanvas.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, viewport.width, viewport.height)
      await page.render({ canvasContext: ctx, viewport }).promise
    }
    if (token !== version) return
    displayScale = scale * dpr
    drawOverlay()
  } catch {
    if (token === version) error.value = t('doc.previewError')
  }
}

function drawOverlay() {
  const overlay = overlayCanvasRef.value
  if (!overlay) return
  const ctx = overlay.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  drawTextWatermark(ctx, overlay.width, overlay.height, props.options, displayScale)
}

function changePage(delta: number) {
  const next = pageIndex.value + delta
  if (next < 0 || next >= totalPages.value) return
  pageIndex.value = next
  loading.value = true
  const current = ++version
  void renderPage(current).finally(() => {
    if (current === version) loading.value = false
  })
}

watch(
  () => props.src,
  () => {
    void load()
  },
)

watch(
  () => props.options,
  () => drawOverlay(),
  { deep: true },
)

onMounted(() => {
  void load()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        if (!pdf || loading.value) return
        void renderPage()
      }, 180)
    })
    if (bodyRef.value) resizeObserver.observe(bodyRef.value)
  }
})

onBeforeUnmount(() => {
  version++
  pdf?.destroy()
  resizeObserver?.disconnect()
  if (resizeTimer) clearTimeout(resizeTimer)
})
</script>

<template>
  <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-800">
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-baseline gap-2">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('doc.watermarkPreviewTitle') }}
        </span>
        <span v-if="totalPages" class="text-xs text-gray-500 dark:text-gray-400">
          {{ pageIndex + 1 }} / {{ totalPages }}
        </span>
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          :disabled="pageIndex === 0"
          class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-gray-700"
          :aria-label="t('doc.prevPage')"
          @click="changePage(-1)"
        >
          <ChevronLeft :size="16" />
        </button>
        <button
          type="button"
          :disabled="pageIndex >= totalPages - 1"
          class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-gray-700"
          :aria-label="t('doc.nextPage')"
          @click="changePage(1)"
        >
          <ChevronRight :size="16" />
        </button>
      </div>
    </div>

    <div
      ref="bodyRef"
      class="relative flex max-h-[900px] min-h-[260px] items-center justify-center overflow-auto bg-gray-100 p-4 dark:bg-gray-800/60"
    >
      <p v-if="error" class="py-16 text-center text-sm text-red-700 dark:text-red-400">
        {{ error }}
      </p>
      <div v-show="!error" ref="stageRef" class="relative">
        <canvas ref="pageCanvasRef" class="block rounded-md bg-white shadow-sm"></canvas>
        <canvas
          ref="overlayCanvasRef"
          class="pointer-events-none absolute left-0 top-0"
        ></canvas>
      </div>
      <div
        v-if="loading"
        class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-gray-100/70 dark:bg-gray-800/70"
      >
        <div class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          <LoaderCircle :size="16" class="animate-spin" />
          {{ t('doc.previewLoading') }}
        </div>
      </div>
    </div>
  </div>
</template>
