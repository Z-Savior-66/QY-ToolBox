<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Play, ScanLine } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getBaseName } from '@/utils/format'
import { aiCutoutState, cutoutImage, ensureCutoutReady } from '@/utils/aiCutout'

const { t } = useI18n()

const file = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const sourceUrl = ref<string | null>(null)
const sourceCanvas = ref<HTMLCanvasElement | null>(null)
const transparent = ref(true)
const background = ref('#ffffff')
const feather = ref(1)
const threshold = ref(10)
const busy = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const isImage = (input: File) =>
  /^image\//.test(input.type) || /\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(input.name)

const modelStatus = computed(() => {
  if (aiCutoutState.status === 'downloading') return t('aiCutout.downloading')
  if (aiCutoutState.status === 'loading') return t('aiCutout.loadingModel')
  return ''
})

const modelPercent = computed(() => Math.round(aiCutoutState.fraction * 100))

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (busy.value) return
  clearResult()
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
  sourceUrl.value = null
  sourceCanvas.value = null
  file.value = null
  errorText.value = ''
}

async function load(input: File) {
  if (!isImage(input)) {
    errorText.value = t('aiCutout.unsupported')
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
    sourceUrl.value = canvas.toDataURL('image/png')
    errorText.value = ''
  } catch {
    errorText.value = t('aiCutout.unsupported')
  }
}

async function addFiles(files: File[] | FileList) {
  const picked = Array.from(files)[0]
  if (picked) await load(picked)
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void load(picked)
  input.value = ''
}

defineExpose({ addFiles })

async function process() {
  if (!sourceCanvas.value || busy.value) return
  busy.value = true
  errorText.value = ''
  clearResult()
  try {
    await ensureCutoutReady()
    const canvas = await cutoutImage(sourceCanvas.value, {
      feather: feather.value,
      threshold: threshold.value,
      background: transparent.value ? null : background.value,
    })
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    if (!blob) throw new Error('导出失败')
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(file.value?.name ?? '图片')}-抠图.png`
    resultSize.value = blob.size
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : t('aiCutout.failed')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

const handoffMeta: HandoffMeta = { kind: 'image', count: 1 }

const buildHandoff = createBlobHandoffBuilder('image', () => resultBlob.value, {
  name: () => resultName.value,
})

onBeforeUnmount(() => {
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <div
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center transition hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600"
      @click="!busy && fileInputRef?.click()"
      @dragover.prevent
      @drop.prevent="addFiles($event.dataTransfer?.files ?? [])"
    >
      <ScanLine :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('aiCutout.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('aiCutout.uploadHint') }}</p>
      <input
        ref="fileInputRef"
        type="file"
        accept="image/*"
        class="hidden"
        @change="onPick"
      />
    </div>

    <section
      v-if="file && sourceUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ file.name }} · {{ formatBytes(file.size) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('aiCutout.clear') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div class="checkerboard flex min-h-[260px] items-center justify-center overflow-hidden rounded-md border border-gray-200 p-3 dark:border-gray-800">
          <img :src="sourceUrl" alt="" class="max-h-[380px] max-w-full object-contain" />
        </div>

        <div class="space-y-4">
          <div>
            <div class="flex items-center gap-2">
              <ToggleSwitch v-model="transparent" :disabled="busy" />
              <span class="text-sm text-gray-700 dark:text-gray-300">
                {{ t('aiCutout.transparent') }}
              </span>
            </div>
            <div v-if="!transparent" class="mt-3">
              <ColorPickerField v-model="background" :disabled="busy" />
            </div>
          </div>

          <label class="block">
            <span class="mb-1 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>{{ t('aiCutout.threshold') }}</span>
              <span>{{ threshold }}%</span>
            </span>
            <input
              v-model.number="threshold"
              type="range"
              min="0"
              max="60"
              step="1"
              :disabled="busy"
              class="w-full accent-indigo-600"
            />
          </label>

          <label class="block">
            <span class="mb-1 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>{{ t('aiCutout.feather') }}</span>
              <span>{{ feather }}px</span>
            </span>
            <input
              v-model.number="feather"
              type="range"
              min="0"
              max="6"
              step="0.5"
              :disabled="busy"
              class="w-full accent-indigo-600"
            />
          </label>

          <div class="flex justify-end">
            <button
              type="button"
              :disabled="busy"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="process"
            >
              <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
              <Play v-else :size="14" />
              {{ busy ? t('aiCutout.processing') : t('aiCutout.process') }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="busy && modelStatus" class="mt-4 space-y-1.5">
        <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>{{ modelStatus }}</span>
          <span>{{ modelPercent }}%</span>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-500 transition-[width] duration-200 dark:bg-indigo-400"
            :style="{ width: `${modelPercent}%` }"
          ></div>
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
          {{ t('aiCutout.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <div class="checkerboard mt-4 flex min-h-[240px] items-center justify-center overflow-hidden rounded-md border border-gray-200 p-3 dark:border-gray-800">
        <img :src="resultUrl" alt="" class="max-h-[380px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <HandoffMenu source="image/aiCutout" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('aiCutout.download') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.checkerboard {
  background-color: #ffffff;
  background-image:
    linear-gradient(45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(-45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e5e7eb 75%),
    linear-gradient(-45deg, transparent 75%, #e5e7eb 75%);
  background-size: 16px 16px;
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
}

:global(.dark) .checkerboard {
  background-color: #111827;
  background-image:
    linear-gradient(45deg, #374151 25%, transparent 25%),
    linear-gradient(-45deg, #374151 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #374151 75%),
    linear-gradient(-45deg, transparent 75%, #374151 75%);
}
</style>
