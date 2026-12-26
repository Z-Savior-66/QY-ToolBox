<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { Download, IdCard, LoaderCircle, Sparkles } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { aiCutoutState, cutoutImage, ensureCutoutReady } from '@/utils/aiCutout'
import { formatBytes, getBaseName } from '@/utils/format'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

interface PhotoSize {
  key: string
  labelKey: string
  widthMm: number
  heightMm: number
}

const PHOTO_SIZES: PhotoSize[] = [
  { key: 'one', labelKey: 'idPhoto.sizeOne', widthMm: 25, heightMm: 35 },
  { key: 'smallOne', labelKey: 'idPhoto.sizeSmallOne', widthMm: 22, heightMm: 32 },
  { key: 'largeOne', labelKey: 'idPhoto.sizeLargeOne', widthMm: 33, heightMm: 48 },
  { key: 'two', labelKey: 'idPhoto.sizeTwo', widthMm: 35, heightMm: 49 },
  { key: 'smallTwo', labelKey: 'idPhoto.sizeSmallTwo', widthMm: 35, heightMm: 45 },
  { key: 'custom', labelKey: 'idPhoto.sizeCustom', widthMm: 0, heightMm: 0 },
]

const DPI = 300

const file = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const sourceCanvas = ref<HTMLCanvasElement | null>(null)
const sourceUrl = ref<string | null>(null)
const cutoutCanvas = ref<HTMLCanvasElement | null>(null)
const previewCanvas = ref<HTMLCanvasElement | null>(null)
const busy = ref(false)
const errorText = ref('')
const sizeKey = ref('one')
const customWidth = ref(25)
const customHeight = ref(35)
const backgroundKey = ref('white')
const customBackground = ref('#438edb')
const zoom = ref(100)
const offsetX = ref(0)
const offsetY = ref(0)
const exportFormat = ref<'jpg' | 'png'>('jpg')
let bounds: { x: number; y: number; width: number; height: number } | null = null

const sizeOptions = computed(() =>
  PHOTO_SIZES.map((size) => {
    if (size.key === 'custom') return { value: size.key, label: t(size.labelKey) }
    return {
      value: size.key,
      label: `${t(size.labelKey)} · ${size.widthMm}×${size.heightMm} mm`,
    }
  }),
)

const backgroundOptions = computed(() => [
  { value: 'white', label: t('idPhoto.white') },
  { value: 'blue', label: t('idPhoto.blue') },
  { value: 'red', label: t('idPhoto.red') },
  { value: 'custom', label: t('idPhoto.custom') },
])

const backgroundColors: Record<string, string> = {
  white: '#ffffff',
  blue: '#438edb',
  red: '#ff0000',
}

const background = computed(() =>
  backgroundKey.value === 'custom'
    ? customBackground.value
    : (backgroundColors[backgroundKey.value] ?? '#ffffff'),
)

const photoSize = computed(() => {
  const preset = PHOTO_SIZES.find((size) => size.key === sizeKey.value)
  const widthMm =
    preset && preset.key !== 'custom'
      ? preset.widthMm
      : Math.max(10, Math.min(100, Number(customWidth.value) || 25))
  const heightMm =
    preset && preset.key !== 'custom'
      ? preset.heightMm
      : Math.max(10, Math.min(100, Number(customHeight.value) || 35))
  return {
    widthMm,
    heightMm,
    width: Math.round((widthMm / 25.4) * DPI),
    height: Math.round((heightMm / 25.4) * DPI),
  }
})

const modelPercent = computed(() => Math.round(aiCutoutState.fraction * 100))
const modelStatus = computed(() => {
  if (aiCutoutState.status === 'downloading') return t('aiCutout.downloading')
  if (aiCutoutState.status === 'loading') return t('aiCutout.loadingModel')
  return ''
})
const canProcess = computed(() => Boolean(sourceCanvas.value) && !busy.value)
const hasResult = computed(() => Boolean(cutoutCanvas.value))

const formatOptions = [
  { value: 'jpg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
]

function isImage(input: File): boolean {
  return /^image\//.test(input.type) || /\.(png|jpe?g|webp|bmp|avif)$/i.test(input.name)
}

function clearCanvas(canvas: HTMLCanvasElement | null) {
  if (canvas) {
    canvas.width = 0
    canvas.height = 0
  }
}

function clearFile() {
  if (busy.value) return
  clearCanvas(sourceCanvas.value)
  clearCanvas(cutoutCanvas.value)
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
  sourceCanvas.value = null
  sourceUrl.value = null
  cutoutCanvas.value = null
  bounds = null
  file.value = null
  errorText.value = ''
}

async function load(input: File) {
  if (!isImage(input)) {
    errorText.value = t('idPhoto.unsupported')
    return
  }
  if (busy.value) return
  try {
    const bitmap = await createImageBitmap(input)
    const maxSide = 4096
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    clearFile()
    file.value = input
    sourceCanvas.value = canvas
    sourceUrl.value = URL.createObjectURL(input)
    zoom.value = 100
    offsetX.value = 0
    offsetY.value = 0
    errorText.value = ''
  } catch {
    errorText.value = t('idPhoto.unsupported')
  }
}

async function addFiles(files: File[] | FileList) {
  const picked = Array.from(files)[0]
  if (picked) await load(picked)
}

defineExpose({ addFiles })

useHandoffTarget('image/idPhoto', (payload) => addFiles(payload.files))

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void load(picked)
  input.value = ''
}

function alphaBounds(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const { width, height } = canvas
  const data = ctx.getImageData(0, 0, width, height).data
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4
    for (let x = 0; x < width; x += 1) {
      if (data[row + x * 4 + 3] > 12) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

function renderPhoto() {
  const canvas = previewCanvas.value
  if (!canvas) return
  const { width, height } = photoSize.value
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = background.value
  ctx.fillRect(0, 0, width, height)
  const cut = cutoutCanvas.value
  if (!cut || !bounds) return

  const baseScale = Math.min(
    (height * 0.92) / bounds.height,
    (width * 1.04) / bounds.width,
  )
  const scale = baseScale * (zoom.value / 100)
  const drawWidth = cut.width * scale
  const drawHeight = cut.height * scale
  const drawX =
    width / 2 -
    (bounds.x + bounds.width / 2) * scale +
    (offsetX.value / 100) * width
  const drawY =
    height -
    (bounds.y + bounds.height) * scale +
    (offsetY.value / 100) * height
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(cut, drawX, drawY, drawWidth, drawHeight)
}

watch([photoSize, background, zoom, offsetX, offsetY], renderPhoto, { deep: true })

async function process() {
  const source = sourceCanvas.value
  if (!source || busy.value) return
  busy.value = true
  errorText.value = ''
  try {
    await ensureCutoutReady()
    const cut = await cutoutImage(source, {
      feather: 1.5,
      threshold: 8,
      background: null,
    })
    clearCanvas(cutoutCanvas.value)
    cutoutCanvas.value = cut
    bounds = alphaBounds(cut)
    if (!bounds) {
      clearCanvas(cut)
      cutoutCanvas.value = null
      errorText.value = t('idPhoto.noSubject')
      return
    }
    await new Promise((resolve) => requestAnimationFrame(resolve))
    renderPhoto()
  } catch {
    errorText.value = t('idPhoto.failed')
  } finally {
    busy.value = false
  }
}

async function download() {
  const canvas = previewCanvas.value
  if (!canvas || !file.value) return
  const mime = exportFormat.value === 'png' ? 'image/png' : 'image/jpeg'
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, 0.95),
  )
  if (!blob) return
  const sizeName = t(PHOTO_SIZES.find((size) => size.key === sizeKey.value)?.labelKey ?? 'idPhoto.sizeOne')
  const safeSizeName = sizeName.replace(/[\\/:*?"<>|]/g, '')
  saveAs(blob, `${getBaseName(file.value.name)}-${safeSizeName}.${exportFormat.value}`)
}

onBeforeUnmount(() => {
  clearCanvas(sourceCanvas.value)
  clearCanvas(cutoutCanvas.value)
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
})
</script>

<template>
  <div class="space-y-5">
    <div
      v-if="!file"
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center transition hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600"
      @click="fileInputRef?.click()"
      @dragover.prevent
      @drop.prevent="addFiles($event.dataTransfer?.files ?? [])"
    >
      <IdCard :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('idPhoto.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('idPhoto.uploadHint') }}</p>
      <input
        ref="fileInputRef"
        type="file"
        accept="image/*"
        class="hidden"
        @change="onPick"
      />
    </div>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <section
      v-if="file"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <IdCard :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ file.name }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ formatBytes(file.size) }}</p>
        </div>
        <button type="button" class="clear-btn" :disabled="busy" @click="clearFile">
          {{ t('idPhoto.clear') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div class="flex min-h-[320px] items-center justify-center rounded-md border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/40">
          <canvas
            v-show="hasResult"
            ref="previewCanvas"
            class="max-h-[440px] w-auto max-w-full rounded-sm border border-gray-200 shadow-sm dark:border-gray-700"
          ></canvas>
          <img
            v-if="!hasResult && sourceUrl"
            :src="sourceUrl"
            alt=""
            class="max-h-[440px] max-w-full object-contain"
          />
        </div>

        <div class="space-y-4">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('idPhoto.size') }}
            </span>
            <SelectField v-model="sizeKey" :options="sizeOptions" :disabled="busy" />
          </label>
          <div v-if="sizeKey === 'custom'" class="grid grid-cols-2 gap-3">
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('idPhoto.widthMm') }}
              </span>
              <input
                v-model.number="customWidth"
                type="number"
                min="10"
                max="100"
                :disabled="busy"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="selectAllOnFocus"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('idPhoto.heightMm') }}
              </span>
              <input
                v-model.number="customHeight"
                type="number"
                min="10"
                max="100"
                :disabled="busy"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="selectAllOnFocus"
              />
            </label>
          </div>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('idPhoto.background') }}
            </span>
            <SelectField
              v-model="backgroundKey"
              :options="backgroundOptions"
              :disabled="busy"
            />
          </label>
          <div v-if="backgroundKey === 'custom'">
            <ColorPickerField v-model="customBackground" :disabled="busy" />
          </div>

          <label class="block">
            <span class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('idPhoto.zoom') }}</span>
              <span class="text-xs font-normal text-gray-500 dark:text-gray-400">{{ zoom }}%</span>
            </span>
            <div class="flex h-[38px] items-center">
              <input
                v-model.number="zoom"
                type="range"
                min="70"
                max="140"
                step="1"
                :disabled="busy || !hasResult"
                class="w-full accent-indigo-600"
              />
            </div>
          </label>
          <label class="block">
            <span class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('idPhoto.offsetY') }}</span>
              <span class="text-xs font-normal text-gray-500 dark:text-gray-400">{{ offsetY }}%</span>
            </span>
            <div class="flex h-[38px] items-center">
              <input
                v-model.number="offsetY"
                type="range"
                min="-30"
                max="30"
                step="1"
                :disabled="busy || !hasResult"
                class="w-full accent-indigo-600"
              />
            </div>
          </label>
          <label class="block">
            <span class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('idPhoto.offsetX') }}</span>
              <span class="text-xs font-normal text-gray-500 dark:text-gray-400">{{ offsetX }}%</span>
            </span>
            <div class="flex h-[38px] items-center">
              <input
                v-model.number="offsetX"
                type="range"
                min="-30"
                max="30"
                step="1"
                :disabled="busy || !hasResult"
                class="w-full accent-indigo-600"
              />
            </div>
          </label>

          <div class="flex items-end gap-3">
            <label class="block w-28">
              <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('idPhoto.format') }}
              </span>
              <SelectField v-model="exportFormat" :options="formatOptions" :disabled="busy" />
            </label>
            <button
              v-if="hasResult"
              type="button"
              class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              @click="download"
            >
              <Download :size="14" />
              {{ t('idPhoto.download') }}
            </button>
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-start justify-between gap-3">
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ photoSize.width }}×{{ photoSize.height }} px · {{ photoSize.widthMm }}×{{
            photoSize.heightMm
          }}
          mm · {{ DPI }} DPI
        </p>
        <button
          type="button"
          :disabled="!canProcess"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Sparkles v-else :size="14" />
          {{ busy ? t('idPhoto.processing') : hasResult ? t('idPhoto.regenerate') : t('idPhoto.start') }}
        </button>
      </div>

      <div v-if="busy" class="mt-4 flex items-center gap-3">
        <template v-if="aiCutoutState.status === 'downloading' || aiCutoutState.status === 'loading'">
          <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
            <div
              class="h-full rounded-full bg-indigo-600 transition-[width] duration-200"
              :style="{ width: `${modelPercent}%` }"
            ></div>
          </div>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ modelStatus }} {{ modelPercent }}%
          </span>
        </template>
        <span v-else-if="busy" class="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <LoaderCircle :size="14" class="animate-spin" />
          {{ t('idPhoto.cutting') }}
        </span>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>
  </div>
</template>
