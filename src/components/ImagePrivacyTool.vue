<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import RegionSelector, { type Region } from '@/components/RegionSelector.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName } from '@/utils/format'
import { canvasToBlob, getImageOutputFormat, loadImageElement } from '@/utils/imageProcessing'

const { t } = useI18n()

interface GpsPosition {
  latitude: number
  longitude: number
}

interface ExifRow {
  label: string
  value: string
}

const file = ref<File | null>(null)
const imageUrl = ref<string | null>(null)
const imageWidth = ref(0)
const imageHeight = ref(0)
const region = ref<Region>({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 })
const mode = ref<'mosaic' | 'blur'>('mosaic')
const mosaicBlock = ref(16)
const blurRadius = ref(14)
const exifMeta = ref<Record<string, unknown> | null>(null)
const exifGps = ref<GpsPosition | null>(null)
const exifLoading = ref(false)
const busyAction = ref<'redact' | 'strip' | null>(null)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

let exifToken = 0

const modeOptions = computed(() => [
  { value: 'mosaic' as const, label: t('imagePrivacy.mosaic') },
  { value: 'blur' as const, label: t('imagePrivacy.blur') },
])

const strength = computed({
  get: () => (mode.value === 'mosaic' ? mosaicBlock.value : blurRadius.value),
  set: (value: number) => {
    if (mode.value === 'mosaic') mosaicBlock.value = value
    else blurRadius.value = value
  },
})

const strengthMin = computed(() => (mode.value === 'mosaic' ? 6 : 2))
const strengthMax = computed(() => (mode.value === 'mosaic' ? 48 : 40))

const aspectRatio = computed(() =>
  imageWidth.value && imageHeight.value ? imageWidth.value / imageHeight.value : undefined,
)

const metaText = computed(() => {
  if (!file.value) return ''
  return `${file.value.name} · ${imageWidth.value}×${imageHeight.value} · ${formatBytes(file.value.size)}`
})

const exifRows = computed<ExifRow[]>(() => {
  const rows: ExifRow[] = []
  const meta = exifMeta.value
  if (meta) {
    const camera = [meta.Make, meta.Model].filter(Boolean).join(' ')
    if (camera) rows.push({ label: t('imagePrivacy.camera'), value: camera })
    if (meta.LensModel) {
      rows.push({ label: t('imagePrivacy.lens'), value: String(meta.LensModel) })
    }
    const taken = meta.DateTimeOriginal ?? meta.CreateDate ?? meta.ModifyDate
    if (taken) {
      rows.push({ label: t('imagePrivacy.taken'), value: formatDate(taken) })
    }
    const exposure: string[] = []
    const aperture = formatNumber(meta.FNumber)
    if (aperture) exposure.push(`f/${aperture}`)
    if (meta.ExposureTime !== undefined) exposure.push(formatExposure(meta.ExposureTime))
    const iso = formatNumber(meta.ISO, 0)
    if (iso) exposure.push(`ISO ${iso}`)
    const focal = formatNumber(meta.FocalLength)
    if (focal) exposure.push(`${focal} mm`)
    if (exposure.length) {
      rows.push({ label: t('imagePrivacy.exposure'), value: exposure.join(' · ') })
    }
    if (meta.Software) {
      rows.push({ label: t('imagePrivacy.software'), value: String(meta.Software) })
    }
  }
  if (exifGps.value) {
    rows.push({
      label: t('imagePrivacy.location'),
      value: `${exifGps.value.latitude.toFixed(5)}, ${exifGps.value.longitude.toFixed(5)}`,
    })
  }
  return rows
})

function formatDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toLocaleString()
  return String(value)
}

function formatNumber(value: unknown, digits = 1): string | null {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return null
  return Number(number.toFixed(digits)).toString()
}

function formatExposure(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number) || number <= 0) return String(value)
  return number >= 1 ? `${formatNumber(number, 2)} s` : `1/${Math.round(1 / number)} s`
}

function isImage(input: File): boolean {
  return /^image\//.test(input.type) || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(input.name)
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
  file.value = null
  imageWidth.value = 0
  imageHeight.value = 0
  region.value = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
  mode.value = 'mosaic'
  mosaicBlock.value = 16
  blurRadius.value = 14
  exifMeta.value = null
  exifGps.value = null
  exifLoading.value = false
  exifToken++
  errorText.value = ''
  clearResult()
}

async function addFiles(files: FileList | File[]) {
  const input = Array.from(files)[0]
  if (!input) return
  if (!isImage(input)) {
    errorText.value = t('imagePrivacy.unsupported')
    return
  }
  clearFile()
  file.value = input
  imageUrl.value = URL.createObjectURL(input)
  void loadExif(input)
}

defineExpose({ addFiles })

function onDropFiles(files: FileList) {
  if (!busyAction.value) void addFiles(files)
}

async function loadExif(input: File) {
  const token = ++exifToken
  exifLoading.value = true
  try {
    const exifr = await import('exifr')
    const meta = await exifr.parse(input, {
      translateKeys: true,
      translateValues: true,
      reviveValues: true,
      icc: false,
      xmp: false,
      iptc: false,
    })
    if (token !== exifToken) return
    exifMeta.value = meta ?? null
    try {
      const position = await exifr.gps(input)
      if (token !== exifToken) return
      if (Number.isFinite(position?.latitude) && Number.isFinite(position?.longitude)) {
        exifGps.value = position
      }
    } catch {
      // 无 GPS 信息属于正常情况
    }
  } catch {
    if (token === exifToken) exifMeta.value = null
  } finally {
    if (token === exifToken) exifLoading.value = false
  }
}

function onImageLoad(event: Event) {
  const image = event.target as HTMLImageElement
  imageWidth.value = image.naturalWidth
  imageHeight.value = image.naturalHeight
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function applyMosaic(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  source: { x: number; y: number; width: number; height: number },
  target: { x: number; y: number; width: number; height: number },
) {
  const block = Math.max(2, mosaicBlock.value)
  const smallWidth = Math.max(1, Math.ceil(target.width / block))
  const smallHeight = Math.max(1, Math.ceil(target.height / block))
  const temp = document.createElement('canvas')
  temp.width = smallWidth
  temp.height = smallHeight
  const tempContext = temp.getContext('2d')
  if (!tempContext) return
  tempContext.imageSmoothingEnabled = true
  tempContext.drawImage(
    image,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    smallWidth,
    smallHeight,
  )
  context.imageSmoothingEnabled = false
  context.drawImage(
    temp,
    0,
    0,
    smallWidth,
    smallHeight,
    target.x,
    target.y,
    target.width,
    target.height,
  )
  context.imageSmoothingEnabled = true
}

async function exportImage(applyRedaction: boolean) {
  if (!file.value || !imageUrl.value || busyAction.value) return
  busyAction.value = applyRedaction ? 'redact' : 'strip'
  errorText.value = ''
  clearResult()
  try {
    const image = await loadImageElement(imageUrl.value)
    const width = image.naturalWidth
    const height = image.naturalHeight
    const scale = Math.min(1, 8192 / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))
    const target = getImageOutputFormat(file.value)

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('CANVAS_UNAVAILABLE')

    if (target.mime === 'image/jpeg') {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, targetWidth, targetHeight)
    }
    context.drawImage(image, 0, 0, targetWidth, targetHeight)

    if (applyRedaction) {
      const x = clamp(Math.round(region.value.x * targetWidth), 0, targetWidth - 1)
      const y = clamp(Math.round(region.value.y * targetHeight), 0, targetHeight - 1)
      const boxWidth = clamp(Math.round(region.value.width * targetWidth), 1, targetWidth - x)
      const boxHeight = clamp(Math.round(region.value.height * targetHeight), 1, targetHeight - y)
      const box = { x, y, width: boxWidth, height: boxHeight }

      if (mode.value === 'mosaic') {
        const sourceX = clamp(Math.round(box.x / scale), 0, width - 1)
        const sourceY = clamp(Math.round(box.y / scale), 0, height - 1)
        applyMosaic(
          context,
          image,
          {
            x: sourceX,
            y: sourceY,
            width: clamp(Math.round(box.width / scale), 1, width - sourceX),
            height: clamp(Math.round(box.height / scale), 1, height - sourceY),
          },
          box,
        )
      } else {
        context.save()
        context.beginPath()
        context.rect(box.x, box.y, box.width, box.height)
        context.clip()
        context.filter = `blur(${blurRadius.value}px)`
        context.drawImage(image, 0, 0, targetWidth, targetHeight)
        context.filter = 'none'
        context.restore()
      }
    }

    const blob = await canvasToBlob(
      canvas,
      target.mime,
      target.mime === 'image/png' ? undefined : 0.92,
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    const suffix = applyRedaction ? '隐私打码' : '已清除元数据'
    resultName.value = `${getBaseName(file.value.name)}-${suffix}.${target.ext}`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('imagePrivacy.failed')
  } finally {
    busyAction.value = null
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <DropZone
      v-if="!file"
      accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif"
      drag-key="imagePrivacy.upload"
      hint-key="imagePrivacy.uploadHint"
      @files="onDropFiles"
    />

    <section
      v-else
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ metaText }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busyAction !== null"
          @click="clearFile"
        >
          {{ t('imagePrivacy.change') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="relative self-start overflow-hidden rounded-md bg-gray-950">
          <img
            :src="imageUrl ?? ''"
            alt=""
            class="block h-auto max-h-[420px] w-full object-contain"
            draggable="false"
            @load="onImageLoad"
          />
          <RegionSelector
            v-model="region"
            :aspect-ratio="aspectRatio"
            :disabled="busyAction !== null"
            :min-size="0.02"
          />
        </div>

        <div class="space-y-4">
          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('imagePrivacy.exifInfo') }}
            </p>
            <dl v-if="exifRows.length" class="space-y-1 text-xs">
              <div
                v-for="row in exifRows"
                :key="row.label"
                class="flex items-baseline justify-between gap-3"
              >
                <dt class="shrink-0 text-gray-500 dark:text-gray-400">{{ row.label }}</dt>
                <dd class="truncate text-right text-gray-700 dark:text-gray-300" :title="row.value">
                  {{ row.value }}
                </dd>
              </div>
            </dl>
            <p v-else class="text-xs text-gray-500 dark:text-gray-400">
              {{ exifLoading ? t('imagePrivacy.loadingExif') : t('imagePrivacy.noExif') }}
            </p>
          </div>

          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('imagePrivacy.mode') }}
            </p>
            <SegmentedControl
              v-model="mode"
              :options="modeOptions"
              :disabled="busyAction !== null"
            />
          </div>

          <label class="block">
            <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('imagePrivacy.strength') }}
              <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                {{ strength }} px
              </span>
            </span>
            <input
              v-model.number="strength"
              type="range"
              :min="strengthMin"
              :max="strengthMax"
              :step="mode === 'mosaic' ? 2 : 1"
              :disabled="busyAction !== null"
              class="w-full accent-indigo-600"
            />
          </label>

          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('imagePrivacy.metaNote') }}
          </p>

          <div class="space-y-2">
            <button
              type="button"
              :disabled="busyAction !== null"
              class="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="exportImage(true)"
            >
              <LoaderCircle
                v-if="busyAction === 'redact'"
                :size="14"
                class="animate-spin"
              />
              <Download v-else :size="14" />
              {{ t('imagePrivacy.exportRedact') }}
            </button>
            <button
              type="button"
              :disabled="busyAction !== null"
              class="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="exportImage(false)"
            >
              <LoaderCircle
                v-if="busyAction === 'strip'"
                :size="14"
                class="animate-spin"
              />
              <Download v-else :size="14" />
              {{ t('imagePrivacy.exportStrip') }}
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
          {{ t('imagePrivacy.result') }}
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
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('imagePrivacy.download') }}
        </button>
      </div>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
