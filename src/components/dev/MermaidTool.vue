<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import {
  Download,
  FileImage,
  LoaderCircle,
  Maximize,
  RotateCcw,
  TriangleAlert,
  Workflow,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import CopyButton from '@/components/dev/CopyButton.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import {
  MERMAID_EXPORT_BACKGROUND,
  MERMAID_PNG_SCALES,
  buildExportSvg,
  computeExportSize,
  describeMermaidError,
  getMermaidTemplate,
  getMermaidTemplates,
  renderMermaidDiagram,
  type MermaidErrorDescription,
  type MermaidTemplateId,
  type MermaidTheme,
} from '@/utils/dev/mermaid'
import { selectAllOnFocus } from '@/utils/office/common'
const MIN_ZOOM = 0.1
const MAX_ZOOM = 8
const ZOOM_STEP = 1.2
const RENDER_DEBOUNCE = 260

const { t, locale } = useI18n()

const templateId = ref<MermaidTemplateId>('flowchart')
const source = ref(getMermaidTemplate(locale.value, 'flowchart'))

const svg = ref('')
const diagramWidth = ref(0)
const diagramHeight = ref(0)
const rendering = ref(false)
const errorInfo = ref<MermaidErrorDescription | null>(null)

const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const isDragging = ref(false)
const viewportRef = ref<HTMLElement | null>(null)
let dragOrigin = { x: 0, y: 0, panX: 0, panY: 0 }

const pngScale = ref('2')
const pngScaleOptions = MERMAID_PNG_SCALES.map((scale) => ({
  value: String(scale),
  label: `${scale}×`,
}))
const exportingPng = ref(false)
const exportError = ref('')

const isDark = ref(
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
)
const currentTheme = computed<MermaidTheme>(() => (isDark.value ? 'dark' : 'light'))
const background = computed(() => MERMAID_EXPORT_BACKGROUND[currentTheme.value])
const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`)
const templateOptions = computed(() =>
  getMermaidTemplates(locale.value).map((item) => ({
    id: item.id,
    label: t(`dev.mermaid.template.${item.id}`),
  })),
)

let renderTimer: ReturnType<typeof setTimeout> | null = null
let renderSeq = 0
let pendingFit = true
let themeObserver: MutationObserver | null = null

function scheduleRender(delay = RENDER_DEBOUNCE) {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => {
    renderTimer = null
    void runRender()
  }, delay)
}

async function runRender() {
  const code = source.value.trim()
  const seq = ++renderSeq

  if (!code) {
    svg.value = ''
    diagramWidth.value = 0
    diagramHeight.value = 0
    errorInfo.value = null
    rendering.value = false
    return
  }

  rendering.value = true
  try {
    const result = await renderMermaidDiagram(code, currentTheme.value, `qy-mermaid-${seq}`)
    if (seq !== renderSeq) return
    svg.value = result.svg
    diagramWidth.value = result.width
    diagramHeight.value = result.height
    errorInfo.value = null
    rendering.value = false
    if (pendingFit) {
      pendingFit = false
      await nextTick()
      fitToView()
    }
  } catch (error) {
    if (seq !== renderSeq) return
    svg.value = ''
    diagramWidth.value = 0
    diagramHeight.value = 0
    errorInfo.value = describeMermaidError(error)
    rendering.value = false
  }
}

function selectTemplate(id: MermaidTemplateId) {
  templateId.value = id
  source.value = getMermaidTemplate(locale.value, id)
  pendingFit = true
}

function fitToView() {
  const viewport = viewportRef.value
  const width = diagramWidth.value
  const height = diagramHeight.value
  if (!viewport || !width || !height) {
    zoom.value = 1
    pan.value = { x: 0, y: 0 }
    return
  }
  const padding = 28
  const availableWidth = Math.max(viewport.clientWidth - padding * 2, 1)
  const availableHeight = Math.max(viewport.clientHeight - padding * 2, 1)
  const next = Math.min(availableWidth / width, availableHeight / height, 1)
  zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
  pan.value = { x: 0, y: 0 }
}

function resetView() {
  zoom.value = 1
  pan.value = { x: 0, y: 0 }
}

/** 以视口中心为原点缩放，保持指定点下的画面位置不变 */
function applyZoom(nextZoom: number, originX = 0, originY = 0) {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom))
  const ratio = clamped / zoom.value
  pan.value = {
    x: originX - (originX - pan.value.x) * ratio,
    y: originY - (originY - pan.value.y) * ratio,
  }
  zoom.value = clamped
}

function zoomBy(factor: number) {
  applyZoom(zoom.value * factor)
}

function onWheel(event: WheelEvent) {
  const viewport = viewportRef.value
  if (!viewport) return
  const rect = viewport.getBoundingClientRect()
  const originX = event.clientX - rect.left - rect.width / 2
  const originY = event.clientY - rect.top - rect.height / 2
  applyZoom(zoom.value * (event.deltaY < 0 ? 1.12 : 1 / 1.12), originX, originY)
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const viewport = viewportRef.value
  if (!viewport) return
  isDragging.value = true
  dragOrigin = { x: event.clientX, y: event.clientY, panX: pan.value.x, panY: pan.value.y }
  viewport.setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!isDragging.value) return
  pan.value = {
    x: dragOrigin.panX + (event.clientX - dragOrigin.x),
    y: dragOrigin.panY + (event.clientY - dragOrigin.y),
  }
}

function onPointerUp(event: PointerEvent) {
  if (!isDragging.value) return
  isDragging.value = false
  const viewport = viewportRef.value
  if (viewport?.hasPointerCapture(event.pointerId)) {
    viewport.releasePointerCapture(event.pointerId)
  }
}

function exportSvg() {
  if (!svg.value || !diagramWidth.value) return
  const content = buildExportSvg(svg.value, {
    width: diagramWidth.value,
    height: diagramHeight.value,
    background: background.value,
  })
  saveAs(
    new Blob([content], { type: 'image/svg+xml;charset=utf-8' }),
    `mermaid-${templateId.value}.svg`,
  )
}

function loadSvgImage(content: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'image/svg+xml;charset=utf-8' }))
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('SVG_LOAD_FAILED'))
    }
    image.src = url
  })
}

async function rasterizeSvgToPng(
  content: string,
  width: number,
  height: number,
  fill: string,
): Promise<Blob> {
  const image = await loadSvgImage(content)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('CANVAS_UNAVAILABLE')
  context.fillStyle = fill
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG_ENCODE_FAILED'))
    }, 'image/png')
  })
}

async function exportPng() {
  if (!svg.value || !diagramWidth.value || exportingPng.value) return
  exportingPng.value = true
  exportError.value = ''
  const scale = Number(pngScale.value) || 1
  try {
    const size = computeExportSize(diagramWidth.value, diagramHeight.value, scale)
    const content = buildExportSvg(svg.value, {
      width: size.width,
      height: size.height,
      background: background.value,
    })
    const blob = await rasterizeSvgToPng(content, size.width, size.height, background.value)
    saveAs(blob, `mermaid-${templateId.value}-${scale}x.png`)
  } catch {
    exportError.value = t('dev.mermaid.exportFailed')
  } finally {
    exportingPng.value = false
  }
}

watch(source, () => scheduleRender())
watch(templateId, () => {
  exportError.value = ''
})

onMounted(() => {
  themeObserver = new MutationObserver(() => {
    const dark = document.documentElement.classList.contains('dark')
    if (dark === isDark.value) return
    isDark.value = dark
    scheduleRender(0)
  })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  scheduleRender(0)
})

onBeforeUnmount(() => {
  renderSeq += 1
  if (renderTimer) clearTimeout(renderTimer)
  themeObserver?.disconnect()
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <button
        v-for="item in templateOptions"
        :key="item.id"
        type="button"
        class="rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
        :class="
          templateId === item.id
            ? 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700'
            : 'border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
        "
        @click="selectTemplate(item.id)"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ t('dev.mermaid.source') }}
          </h3>
          <CopyButton :value="source" />
        </div>
        <textarea
          v-model="source"
          rows="16"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          class="scrollbar-thin mt-2 min-h-[360px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </section>

      <section
        class="flex min-w-0 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
      >
        <div
          class="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <div class="flex items-center gap-0.5">
            <button
              type="button"
              :disabled="!svg"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              :aria-label="t('dev.mermaid.zoomOut')"
              :title="t('dev.mermaid.zoomOut')"
              @click="zoomBy(1 / ZOOM_STEP)"
            >
              <ZoomOut :size="15" />
            </button>
            <span
              class="w-11 text-center text-xs font-medium text-gray-600 tabular-nums dark:text-gray-300"
              >{{ zoomPercent }}</span
            >
            <button
              type="button"
              :disabled="!svg"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              :aria-label="t('dev.mermaid.zoomIn')"
              :title="t('dev.mermaid.zoomIn')"
              @click="zoomBy(ZOOM_STEP)"
            >
              <ZoomIn :size="15" />
            </button>
            <button
              type="button"
              :disabled="!svg"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              :aria-label="t('dev.mermaid.fit')"
              :title="t('dev.mermaid.fit')"
              @click="fitToView"
            >
              <Maximize :size="15" />
            </button>
            <button
              type="button"
              :disabled="!svg"
              class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              :aria-label="t('dev.mermaid.reset')"
              :title="t('dev.mermaid.reset')"
              @click="resetView"
            >
              <RotateCcw :size="15" />
            </button>
          </div>

          <div class="ml-auto flex flex-wrap items-center gap-1.5">
            <div class="w-[68px]" :title="t('dev.mermaid.scale')">
              <SelectField
                v-model="pngScale"
                :options="pngScaleOptions"
                size="sm"
                :disabled="!svg || exportingPng"
                :aria-label="t('dev.mermaid.scale')"
              />
            </div>
            <button
              type="button"
              :disabled="!svg"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              @click="exportSvg"
            >
              <Download :size="14" />
              {{ t('dev.mermaid.exportSvg') }}
            </button>
            <button
              type="button"
              :disabled="!svg || exportingPng"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="exportPng"
            >
              <LoaderCircle v-if="exportingPng" :size="14" class="animate-spin" />
              <FileImage v-else :size="14" />
              {{ exportingPng ? t('dev.mermaid.exporting') : t('dev.mermaid.exportPng') }}
            </button>
          </div>
        </div>

        <div
          ref="viewportRef"
          class="relative h-[440px] cursor-grab touch-none overflow-hidden select-none"
          :class="isDragging ? 'cursor-grabbing' : ''"
          :style="{ backgroundColor: background }"
          @wheel.prevent="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <div
            v-if="svg"
            class="absolute top-1/2 left-1/2"
            :style="{
              width: `${diagramWidth}px`,
              height: `${diagramHeight}px`,
              transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }"
          >
            <!-- Mermaid 在 securityLevel: strict 下生成并清洗 SVG -->
            <!-- eslint-disable vue/no-v-html -->
            <div class="mermaid-canvas h-full w-full" v-html="svg"></div>
            <!-- eslint-enable vue/no-v-html -->
          </div>

          <div
            v-if="!svg && errorInfo"
            class="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto p-6 text-center"
            :class="isDark ? 'text-gray-200' : 'text-gray-700'"
          >
            <TriangleAlert :size="28" class="shrink-0 text-red-500 dark:text-red-400" />
            <p class="text-sm font-semibold text-red-700 dark:text-red-300">
              {{ t('dev.mermaid.invalid') }}
            </p>
            <p v-if="errorInfo.line" class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('dev.mermaid.errorAt', { line: errorInfo.line, column: errorInfo.column ?? 1 }) }}
            </p>
            <pre
              class="max-h-56 max-w-full overflow-auto rounded-md bg-red-50 p-3 text-left font-mono text-xs leading-5 break-all whitespace-pre-wrap text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >{{ errorInfo.message }}</pre
            >
          </div>

          <div
            v-else-if="!svg && rendering"
            class="absolute inset-0 flex flex-col items-center justify-center gap-2"
            :class="isDark ? 'text-gray-400' : 'text-gray-500'"
          >
            <LoaderCircle :size="24" class="animate-spin" />
            <p class="text-xs">{{ t('dev.mermaid.rendering') }}</p>
          </div>

          <div
            v-else-if="!svg"
            class="absolute inset-0 flex flex-col items-center justify-center gap-2"
            :class="isDark ? 'text-gray-500' : 'text-gray-400'"
          >
            <Workflow :size="32" />
            <p class="text-sm">{{ t('dev.mermaid.empty') }}</p>
          </div>

          <div
            v-if="rendering && svg"
            class="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-md bg-white/85 px-2 py-1 text-[11px] text-gray-600 shadow-sm dark:bg-gray-900/85 dark:text-gray-300"
          >
            <LoaderCircle :size="12" class="animate-spin" />
            {{ t('dev.mermaid.rendering') }}
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-200 px-3 py-2 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <span>{{ t('dev.mermaid.dragHint') }}</span>
          <span class="flex items-center gap-3">
            <span v-if="svg">{{ t('dev.mermaid.diagramSize', { width: Math.round(diagramWidth), height: Math.round(diagramHeight) }) }}</span>
            <span v-if="exportError" class="text-red-700 dark:text-red-400">{{ exportError }}</span>
          </span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.mermaid-canvas :deep(svg) {
  display: block;
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
}
</style>
