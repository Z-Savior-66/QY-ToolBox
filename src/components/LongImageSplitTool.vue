<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import JSZip from 'jszip'
import { Archive, Download, LoaderCircle, X } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getBaseName } from '@/utils/format'
import { canvasToBlob, isImageFile, loadImageElement } from '@/utils/imageProcessing'
import {
  MAX_SPLIT_SEGMENTS,
  insertSplitLine,
  linesByCount,
  linesByFixedHeight,
  moveSplitLine,
  normalizeSplitLines,
  removeSplitLine,
  segmentsFromLines,
  splitPartName,
  type SplitMode,
  type SplitSegment,
} from '@/utils/longImageSplit'

const { t } = useI18n()

type OutputMime = 'image/png' | 'image/jpeg' | 'image/webp'

const MAX_CANVAS_SIDE = 16384

const file = ref<File | null>(null)
const imageUrl = ref<string | null>(null)
const imageWidth = ref(0)
const imageHeight = ref(0)
const mode = ref<SplitMode>('height')
const fixedHeight = ref(1080)
const partCount = ref(2)
const manualLines = ref<number[]>([])
const outputFormat = ref<OutputMime>('image/png')
const quality = ref(0.92)
const busy = ref<'zip' | number | null>(null)
const zipProgress = ref(0)
const errorText = ref('')
const previewWrapRef = ref<HTMLElement | null>(null)

let sourceImage: HTMLImageElement | null = null
let dragLine: {
  index: number
  pointerId: number
  startClientY: number
  startLine: number
  rectHeight: number
} | null = null

const modeOptions = computed(() => [
  { value: 'height' as const, label: t('longSplit.modeHeight') },
  { value: 'count' as const, label: t('longSplit.modeCount') },
  { value: 'manual' as const, label: t('longSplit.modeManual') },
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

const lines = computed(() => {
  if (imageHeight.value <= 1) return []
  if (mode.value === 'height') return linesByFixedHeight(imageHeight.value, fixedHeight.value)
  if (mode.value === 'count') return linesByCount(imageHeight.value, partCount.value)
  return normalizeSplitLines(imageHeight.value, manualLines.value)
})

const segments = computed(() => segmentsFromLines(imageHeight.value, lines.value))

const fixedMin = computed(() => Math.max(1, Math.ceil(imageHeight.value / MAX_SPLIT_SEGMENTS)))
const fixedMax = computed(() => Math.max(1, imageHeight.value - 1))
const countMax = computed(() => Math.max(2, Math.min(MAX_SPLIT_SEGMENTS, imageHeight.value)))
const busyLocked = computed(() => busy.value !== null)

const metaText = computed(() => {
  if (!file.value) return ''
  return `${file.value.name} · ${imageWidth.value}×${imageHeight.value} · ${formatBytes(file.value.size)}`
})

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function formatExt(mime: OutputMime): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  return 'png'
}

function clearSource() {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
  file.value = null
  sourceImage = null
  imageWidth.value = 0
  imageHeight.value = 0
  mode.value = 'height'
  fixedHeight.value = 1080
  partCount.value = 2
  manualLines.value = []
  dragLine = null
  busy.value = null
  zipProgress.value = 0
  errorText.value = ''
}

function clearFile() {
  if (busy.value !== null) return
  clearSource()
}

async function addFiles(files: FileList | File[]) {
  const input = Array.from(files)[0]
  if (!input) return
  if (busy.value !== null) return
  if (!isImageFile(input)) {
    errorText.value = t('longSplit.unsupported')
    return
  }
  const url = URL.createObjectURL(input)
  try {
    const img = await loadImageElement(url)
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('EMPTY_IMAGE')
    clearSource()
    file.value = input
    imageUrl.value = url
    sourceImage = img
    imageWidth.value = img.naturalWidth
    imageHeight.value = img.naturalHeight
    mode.value = 'height'
    const height = imageHeight.value
    const min = Math.max(1, Math.ceil(height / MAX_SPLIT_SEGMENTS))
    const max = Math.max(1, height - 1)
    const fallback = height > 1080 ? 1080 : Math.max(1, Math.round(height / 2))
    fixedHeight.value = clamp(fallback, min, max)
    partCount.value = 2
    manualLines.value = []
  } catch {
    URL.revokeObjectURL(url)
    errorText.value = t('longSplit.loadFailed')
  }
}

function onDropFiles(files: FileList) {
  if (busy.value === null) void addFiles(files)
}

defineExpose({ addFiles })

function onNumberFocus(event: FocusEvent) {
  ;(event.target as HTMLInputElement).select()
}

function onFixedHeightInput(event: Event) {
  const value = Math.round(Number((event.target as HTMLInputElement).value))
  if (!Number.isFinite(value)) return
  fixedHeight.value = clamp(value, fixedMin.value, fixedMax.value)
}

function syncFixedHeight(event: Event) {
  ;(event.target as HTMLInputElement).value = String(fixedHeight.value)
}

function onCountInput(event: Event) {
  const value = Math.round(Number((event.target as HTMLInputElement).value))
  if (!Number.isFinite(value)) return
  partCount.value = clamp(value, 2, countMax.value)
}

function syncCount(event: Event) {
  ;(event.target as HTMLInputElement).value = String(partCount.value)
}

watch(mode, (next, prev) => {
  if (next !== 'manual' || prev === 'manual' || !imageHeight.value) return
  let seed: number[] = []
  if (prev === 'height') seed = linesByFixedHeight(imageHeight.value, fixedHeight.value)
  else if (prev === 'count') seed = linesByCount(imageHeight.value, partCount.value)
  manualLines.value = normalizeSplitLines(imageHeight.value, seed)
})

function onPreviewClick(event: MouseEvent) {
  if (mode.value !== 'manual' || busy.value !== null) return
  if (manualLines.value.length >= MAX_SPLIT_SEGMENTS - 1) return
  const rect = previewWrapRef.value?.getBoundingClientRect()
  if (!rect || !rect.height || imageHeight.value <= 1) return
  const y = ((event.clientY - rect.top) / rect.height) * imageHeight.value
  manualLines.value = insertSplitLine(imageHeight.value, manualLines.value, Math.round(y))
}

function removeManualLine(index: number) {
  if (busy.value !== null) return
  manualLines.value = removeSplitLine(manualLines.value, index)
}

function clearManualLines() {
  if (busy.value !== null) return
  manualLines.value = []
}

function onLinePointerDown(event: PointerEvent, index: number) {
  if (mode.value !== 'manual' || busy.value !== null || event.button !== 0) return
  const rect = previewWrapRef.value?.getBoundingClientRect()
  if (!rect || !rect.height) return
  event.preventDefault()
  event.stopPropagation()
  const target = event.currentTarget as HTMLElement
  try {
    target.setPointerCapture(event.pointerId)
  } catch {
    // 忽略不支持指针捕获的情况
  }
  dragLine = {
    index,
    pointerId: event.pointerId,
    startClientY: event.clientY,
    startLine: manualLines.value[index] ?? 0,
    rectHeight: rect.height,
  }
}

function onLinePointerMove(event: PointerEvent) {
  if (!dragLine || dragLine.pointerId !== event.pointerId || !imageHeight.value) return
  if (mode.value !== 'manual' || busy.value !== null) return
  const delta = ((event.clientY - dragLine.startClientY) / dragLine.rectHeight) * imageHeight.value
  const nextY = Math.round(dragLine.startLine + delta)
  const current = manualLines.value[dragLine.index]
  if (current === undefined) return
  const next = moveSplitLine(imageHeight.value, manualLines.value, dragLine.index, nextY)
  if (next[dragLine.index] !== current) manualLines.value = next
}

function onLinePointerUp(event: PointerEvent) {
  if (!dragLine || dragLine.pointerId !== event.pointerId) return
  dragLine = null
  try {
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
  } catch {
    // 指针可能已释放
  }
}

function partName(segment: SplitSegment, ext: string): string {
  const base = getBaseName(file.value?.name ?? '长图')
  return splitPartName(base, segment.index, segments.value.length, ext)
}

async function encodeSegment(segment: SplitSegment): Promise<Blob> {
  if (!sourceImage || !imageWidth.value) throw new Error('NO_IMAGE')
  if (imageWidth.value > MAX_CANVAS_SIDE || segment.height > MAX_CANVAS_SIDE) {
    throw new Error('TOO_LARGE')
  }
  const canvas = document.createElement('canvas')
  canvas.width = imageWidth.value
  canvas.height = segment.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE')
  ctx.imageSmoothingEnabled = false
  const mime = outputFormat.value
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(
    sourceImage,
    0,
    segment.start,
    imageWidth.value,
    segment.height,
    0,
    0,
    imageWidth.value,
    segment.height,
  )
  return canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : quality.value)
}

function exportError(error: unknown): string {
  return error instanceof Error && error.message === 'TOO_LARGE'
    ? t('longSplit.segmentTooLarge')
    : t('longSplit.failed')
}

async function downloadSegment(segment: SplitSegment) {
  if (busy.value !== null || !file.value) return
  busy.value = segment.index
  errorText.value = ''
  try {
    const blob = await encodeSegment(segment)
    saveAs(blob, partName(segment, formatExt(outputFormat.value)))
  } catch (error) {
    errorText.value = exportError(error)
  } finally {
    busy.value = null
  }
}

async function downloadZip() {
  if (busy.value !== null || !file.value || !segments.value.length) return
  busy.value = 'zip'
  zipProgress.value = 0
  errorText.value = ''
  const list = segments.value
  const ext = formatExt(outputFormat.value)
  try {
    const zip = new JSZip()
    for (let i = 0; i < list.length; i++) {
      const segment = list[i]
      const blob = await encodeSegment(segment)
      zip.file(partName(segment, ext), blob)
      zipProgress.value = (i + 1) / list.length
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    saveAs(blob, `${getBaseName(file.value.name)}-切分.zip`)
  } catch (error) {
    errorText.value = exportError(error)
  } finally {
    busy.value = null
    zipProgress.value = 0
  }
}

const handoffMeta = computed<HandoffMeta | null>(() =>
  file.value && segments.value.length ? { kind: 'image', count: segments.value.length } : null,
)

/** 按当前切分参数逐段编码，点击发送时才执行 */
const buildHandoff = createBlobHandoffBuilder(
  'image',
  async () => {
    const list = segments.value
    if (!file.value || !list.length) return []
    const ext = formatExt(outputFormat.value)
    return Promise.all(
      list.map(async (segment) => ({
        blob: await encodeSegment(segment),
        name: partName(segment, ext),
      })),
    )
  },
  { emptyMessage: '没有可发送的图片' },
)

onBeforeUnmount(() => {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  sourceImage = null
  dragLine = null
})
</script>

<template>
  <div class="space-y-5">
    <DropZone
      v-if="!file"
      accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif"
      drag-key="longSplit.upload"
      hint-key="longSplit.uploadHint"
      @files="onDropFiles"
    />

    <section
      v-else
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ metaText }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busyLocked"
          @click="clearFile"
        >
          {{ t('longSplit.change') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div class="min-w-0 self-start rounded-md bg-gray-950 p-3">
          <div class="scrollbar-none max-h-[520px] overflow-auto">
            <div ref="previewWrapRef" class="relative mx-auto w-full select-none">
              <img
                :src="imageUrl ?? ''"
                alt=""
                class="block h-auto w-full"
                draggable="false"
              />
              <template v-if="imageHeight > 1">
                <div
                  v-if="mode === 'manual'"
                  class="absolute inset-0 z-0 cursor-copy"
                  @click="onPreviewClick"
                ></div>
                <div
                  v-for="(line, index) in lines"
                  :key="index"
                  class="absolute inset-x-0 z-10 flex h-5 -translate-y-1/2 items-center"
                  :class="mode === 'manual' ? 'cursor-ns-resize touch-none' : 'pointer-events-none'"
                  :style="{ top: `${(line / imageHeight) * 100}%` }"
                  @pointerdown="onLinePointerDown($event, index)"
                  @pointermove="onLinePointerMove"
                  @pointerup="onLinePointerUp"
                  @pointercancel="onLinePointerUp"
                  @click.stop
                >
                  <div
                    class="h-[2px] flex-1 bg-indigo-400 shadow-[0_0_0_1px_rgba(255,255,255,0.35)] dark:bg-indigo-300"
                  ></div>
                  <span
                    class="mx-1 rounded bg-indigo-600/90 px-1.5 py-0.5 text-[10px] leading-none font-medium tabular-nums text-white"
                  >
                    {{ line }} px
                  </span>
                  <button
                    v-if="mode === 'manual'"
                    type="button"
                    class="mr-1 inline-flex h-5 w-5 items-center justify-center rounded bg-black/70 text-white transition hover:bg-red-600"
                    :aria-label="t('longSplit.removeLine')"
                    :title="t('longSplit.removeLine')"
                    @pointerdown.stop
                    @click.stop="removeManualLine(index)"
                  >
                    <X :size="12" />
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('longSplit.mode') }}
            </p>
            <SegmentedControl
              v-model="mode"
              :options="modeOptions"
              :disabled="busyLocked"
            />
          </div>

          <div v-if="mode === 'height'">
            <label
              for="long-split-height"
              class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {{ t('longSplit.height') }}
            </label>
            <div class="flex items-center gap-2">
              <input
                id="long-split-height"
                :value="fixedHeight"
                type="number"
                :min="fixedMin"
                :max="fixedMax"
                :disabled="busyLocked"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="onNumberFocus"
                @input="onFixedHeightInput"
                @change="syncFixedHeight"
              />
              <span class="shrink-0 text-sm text-gray-500 dark:text-gray-400">px</span>
            </div>
          </div>

          <div v-else-if="mode === 'count'">
            <label
              for="long-split-count"
              class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {{ t('longSplit.count') }}
            </label>
            <input
              id="long-split-count"
              :value="partCount"
              type="number"
              min="2"
              :max="countMax"
              :disabled="busyLocked"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
              @input="onCountInput"
              @change="syncCount"
            />
          </div>

          <div v-else class="space-y-2">
            <button
              type="button"
              class="clear-btn"
              :disabled="busyLocked || !manualLines.length"
              @click="clearManualLines"
            >
              {{ t('longSplit.clearLines') }}
            </button>
          </div>

          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('longSplit.segments', { n: segments.length }) }}
            <template v-if="!lines.length"> · {{ t('longSplit.noSplit') }}</template>
          </p>

          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('longSplit.format') }}
            </p>
            <SegmentedControl
              v-model="outputFormat"
              :options="formatOptions"
              :disabled="busyLocked"
            />
            <label v-if="isLossy" class="mt-3 block">
              <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('longSplit.quality') }}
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
                :disabled="busyLocked"
                class="w-full accent-indigo-600"
              />
            </label>
          </div>

          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('longSplit.losslessNote') }}
          </p>
        </div>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section
      v-if="file && segments.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('longSplit.result') }}
          </h2>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('longSplit.resultMeta', { n: segments.length, width: imageWidth }) }}
          </p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          :disabled="busyLocked"
          @click="downloadZip"
        >
          <LoaderCircle v-if="busy === 'zip'" :size="14" class="animate-spin" />
          <Archive v-else :size="14" />
          {{
            busy === 'zip'
              ? `${t('longSplit.zipping')} ${Math.round(zipProgress * 100)}%`
              : t('longSplit.downloadZip')
          }}
        </button>
        <HandoffMenu source="image/longSplit" :meta="handoffMeta" :build="buildHandoff" />
      </div>

      <ul class="scrollbar-none max-h-[360px] space-y-2 overflow-y-auto pr-1">
        <li
          v-for="segment in segments"
          :key="segment.index"
          class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <div class="flex min-w-0 items-baseline gap-2 text-sm">
            <span class="shrink-0 font-medium text-gray-900 dark:text-gray-100">
              {{ t('longSplit.segment', { n: segment.index + 1 }) }}
            </span>
            <span class="truncate text-xs tabular-nums text-gray-500 dark:text-gray-400">
              {{ segment.start }} – {{ segment.end }} px · {{ imageWidth }}×{{ segment.height }}
            </span>
          </div>
          <button
            type="button"
            class="clear-btn gap-1.5"
            :disabled="busyLocked"
            @click="downloadSegment(segment)"
          >
            <LoaderCircle
              v-if="busy === segment.index"
              :size="13"
              class="animate-spin"
            />
            <Download v-else :size="13" />
            {{ busy === segment.index ? t('longSplit.downloading') : t('longSplit.download') }}
          </button>
        </li>
      </ul>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
