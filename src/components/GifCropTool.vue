<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Play, Trash2 } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import RegionSelector, { type Region } from '@/components/RegionSelector.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatAudioTime } from '@/utils/audio'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import { cropGif, GifCancelledError, probeGif, type GifInfo } from '@/utils/gifCrop'

const { t } = useI18n()

const file = ref<File | null>(null)
const gifUrl = ref<string | null>(null)
const info = ref<GifInfo | null>(null)
const errorText = ref('')
const isProcessing = ref(false)
const progress = ref(0)
const cancelled = ref(false)
const region = ref<Region>({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 })
const outputWidth = ref(0)
const loop = ref(true)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const outputWidthOptions = computed(() => [
  { value: 0, label: t('gifCrop.originalWidth') },
  { value: 320, label: '320 px' },
  { value: 480, label: '480 px' },
  { value: 640, label: '640 px' },
  { value: 800, label: '800 px' },
  { value: 1024, label: '1024 px' },
])

const gifWidth = computed(() => info.value?.width ?? 0)
const gifHeight = computed(() => info.value?.height ?? 0)
const aspectRatio = computed(() =>
  gifWidth.value && gifHeight.value ? gifWidth.value / gifHeight.value : undefined,
)

const cropX = computed(() => Math.round(region.value.x * gifWidth.value))
const cropY = computed(() => Math.round(region.value.y * gifHeight.value))
const cropWidth = computed(() =>
  Math.max(1, Math.round(region.value.width * gifWidth.value)),
)
const cropHeight = computed(() =>
  Math.max(1, Math.round(region.value.height * gifHeight.value)),
)

function isGif(input: File): boolean {
  return /gif/i.test(input.type) || getFileExt(input.name) === 'gif'
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (gifUrl.value) URL.revokeObjectURL(gifUrl.value)
  gifUrl.value = null
  file.value = null
  info.value = null
  region.value = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
  outputWidth.value = 0
  clearResult()
  errorText.value = ''
}

async function addFiles(files: FileList | File[]) {
  const input = Array.from(files)[0]
  if (!input) return
  if (!isGif(input)) {
    errorText.value = t('gifCrop.unsupported')
    return
  }
  errorText.value = ''
  clearResult()
  try {
    const probed = await probeGif(input)
    if (probed.frameCount > 600) throw new Error('too many frames')
    if (gifUrl.value) URL.revokeObjectURL(gifUrl.value)
    file.value = input
    info.value = probed
    gifUrl.value = URL.createObjectURL(input)
    region.value = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
    outputWidth.value = 0
  } catch (error) {
    errorText.value =
      error instanceof Error && /too many|帧数/.test(error.message)
        ? t('gifCrop.tooManyFrames')
        : t('gifCrop.errorDecode')
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function setRegion(partial: Partial<Region>) {
  const next = { ...region.value, ...partial }
  next.width = clamp(next.width, 1 / Math.max(1, gifWidth.value), 1)
  next.height = clamp(next.height, 1 / Math.max(1, gifHeight.value), 1)
  next.x = clamp(next.x, 0, 1 - next.width)
  next.y = clamp(next.y, 0, 1 - next.height)
  region.value = next
}

function onCropX(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  const x = clamp(Math.round(value), 0, Math.max(0, gifWidth.value - 1))
  setRegion({ x: x / Math.max(1, gifWidth.value) })
}

function onCropY(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  const y = clamp(Math.round(value), 0, Math.max(0, gifHeight.value - 1))
  setRegion({ y: y / Math.max(1, gifHeight.value) })
}

function onCropWidth(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  const width = clamp(Math.round(value), 1, Math.max(1, gifWidth.value - cropX.value))
  setRegion({ width: width / Math.max(1, gifWidth.value) })
}

function onCropHeight(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  const height = clamp(Math.round(value), 1, Math.max(1, gifHeight.value - cropY.value))
  setRegion({ height: height / Math.max(1, gifHeight.value) })
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function syncNumberInput(e: Event, value: number) {
  ;(e.target as HTMLInputElement).value = String(value)
}

async function process() {
  const input = file.value
  const meta = info.value
  if (!input || !meta || isProcessing.value) return
  isProcessing.value = true
  cancelled.value = false
  progress.value = 0
  errorText.value = ''
  clearResult()
  try {
    const blob = await cropGif(
      input,
      {
        x: cropX.value,
        y: cropY.value,
        width: cropWidth.value,
        height: cropHeight.value,
        outputWidth: outputWidth.value,
        loop: loop.value,
      },
      (value) => (progress.value = value),
      () => cancelled.value,
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-裁剪.gif`
    resultSize.value = blob.size
  } catch (error) {
    if (!(error instanceof GifCancelledError)) {
      errorText.value =
        error instanceof Error && /帧数/.test(error.message)
          ? t('gifCrop.tooManyFrames')
          : t('gifCrop.errorExport')
    }
  } finally {
    isProcessing.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  if (gifUrl.value) URL.revokeObjectURL(gifUrl.value)
  clearResult()
})

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <DropZone
      accept=".gif,image/gif"
      drag-key="gifCrop.drag"
      hint-key="gifCrop.uploadHint"
      @files="addFiles"
    />

    <section
      v-if="file && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('gifCrop.title') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file.name }} · {{ info.width }}×{{ info.height }} · {{ info.frameCount }}
            {{ t('gifCrop.frames') }} · {{ formatAudioTime(info.duration) }} ·
            {{ formatBytes(file.size) }}
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700"
          @click="clearFile"
        >
          {{ t('gifCrop.clearFile') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="relative overflow-hidden rounded-md bg-black">
          <img
            :src="gifUrl ?? ''"
            alt=""
            class="max-h-[420px] w-full object-contain"
            draggable="false"
          />
          <RegionSelector
            v-model="region"
            :aspect-ratio="aspectRatio"
            :disabled="isProcessing"
            :min-size="0.02"
          />
        </div>

        <div class="space-y-4">
          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifCrop.region') }}
            </p>
            <div class="grid grid-cols-2 gap-3">
              <label class="space-y-1">
                <span class="text-xs text-gray-500 dark:text-gray-400">X</span>
                <input
                  :value="cropX"
                  type="number"
                  min="0"
                  :max="Math.max(0, gifWidth - 1)"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onCropX"
                  @change="syncNumberInput($event, cropX)"
                />
              </label>
              <label class="space-y-1">
                <span class="text-xs text-gray-500 dark:text-gray-400">Y</span>
                <input
                  :value="cropY"
                  type="number"
                  min="0"
                  :max="Math.max(0, gifHeight - 1)"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onCropY"
                  @change="syncNumberInput($event, cropY)"
                />
              </label>
              <label class="space-y-1">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('gifCrop.width') }}</span>
                <input
                  :value="cropWidth"
                  type="number"
                  min="1"
                  :max="Math.max(1, gifWidth - cropX)"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onCropWidth"
                  @change="syncNumberInput($event, cropWidth)"
                />
              </label>
              <label class="space-y-1">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('gifCrop.height') }}</span>
                <input
                  :value="cropHeight"
                  type="number"
                  min="1"
                  :max="Math.max(1, gifHeight - cropY)"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onCropHeight"
                  @change="syncNumberInput($event, cropHeight)"
                />
              </label>
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifCrop.outputWidth') }}
            </label>
            <SelectField
              :model-value="outputWidth"
              :options="outputWidthOptions"
              :disabled="isProcessing"
              @update:model-value="outputWidth = Number($event)"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.loop') }}
            </label>
            <div class="flex h-[38px] items-center">
              <ToggleSwitch
                :model-value="loop"
                :disabled="isProcessing"
                @update:model-value="loop = $event"
              />
            </div>
          </div>

          <div v-if="isProcessing" class="space-y-1">
            <div class="h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                class="h-full rounded-full bg-indigo-600 transition-[width] dark:bg-indigo-400"
                :style="{ width: `${Math.round(progress * 100)}%` }"
              ></div>
            </div>
            <p class="text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
              {{ Math.round(progress * 100) }}%
            </p>
          </div>

          <div class="flex justify-end gap-2">
            <button
              v-if="isProcessing"
              type="button"
              class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="cancelled = true"
            >
              {{ t('gifCrop.cancel') }}
            </button>
            <button
              type="button"
              :disabled="isProcessing"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="process"
            >
              <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
              <Play v-else :size="14" />
              {{ isProcessing ? t('gifCrop.processing') : t('gifCrop.process') }}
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
      <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('gifCrop.result') }}
      </h2>
      <div class="flex min-h-[200px] items-center justify-center overflow-hidden rounded-md bg-black">
        <img :src="resultUrl" alt="" class="max-h-[420px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-red-50 hover:text-red-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            @click="clearResult"
          >
            <Trash2 :size="14" />
            {{ t('gifCrop.clearResult') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('gifCrop.download') }}
          </button>
        </div>
      </div>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
