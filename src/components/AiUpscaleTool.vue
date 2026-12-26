<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Play, ScanSearch } from 'lucide-vue-next'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getBaseName } from '@/utils/format'
import { aiUpscaleState, upscaleImage } from '@/utils/aiUpscale'

const { t } = useI18n()

const file = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const sourceUrl = ref<string | null>(null)
const sourceCanvas = ref<HTMLCanvasElement | null>(null)
const sourceSize = ref({ width: 0, height: 0 })
const busy = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)
const resultDimensions = ref({ width: 0, height: 0 })
const scaledNote = ref('')

/** 超过上限直接拒绝，避免解码超大图片占用过多内存 */
const MAX_SOURCE = 2048
const MAX_INPUT = 1024

const isImage = (input: File) =>
  /^image\//.test(input.type) || /\.(png|jpe?g|webp|bmp|avif)$/i.test(input.name)

const stageText = computed(() => {
  if (aiUpscaleState.status === 'downloading') return t('aiUpscale.downloading')
  if (aiUpscaleState.status === 'loading') return t('aiUpscale.loadingModel')
  if (aiUpscaleState.status === 'running') return t('aiUpscale.tiling')
  return ''
})

const stagePercent = computed(() => Math.round(aiUpscaleState.fraction * 100))

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
  resultDimensions.value = { width: 0, height: 0 }
}

function clearFile() {
  if (busy.value) return
  clearResult()
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
  sourceUrl.value = null
  sourceCanvas.value = null
  sourceSize.value = { width: 0, height: 0 }
  file.value = null
  scaledNote.value = ''
  errorText.value = ''
}

async function load(input: File) {
  if (!isImage(input)) {
    errorText.value = t('aiUpscale.unsupported')
    return
  }
  if (busy.value) return
  try {
    const bitmap = await createImageBitmap(input)
    const maxSide = Math.max(bitmap.width, bitmap.height)
    if (maxSide > MAX_SOURCE) {
      bitmap.close()
      errorText.value = t('aiUpscale.tooLarge')
      return
    }
    const scale = Math.min(1, MAX_INPUT / maxSide)
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    clearFile()
    file.value = input
    sourceCanvas.value = canvas
    sourceSize.value = { width, height }
    sourceUrl.value = canvas.toDataURL('image/png')
    scaledNote.value =
      scale < 1 ? t('aiUpscale.downscaled', { w: width, h: height }) : ''
    errorText.value = ''
  } catch {
    errorText.value = t('aiUpscale.unsupported')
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
    const canvas = await upscaleImage(sourceCanvas.value)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    if (!blob) throw new Error('导出失败')
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(file.value?.name ?? '图片')}-放大2x.png`
    resultSize.value = blob.size
    resultDimensions.value = { width: canvas.width, height: canvas.height }
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : t('aiUpscale.failed')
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
      <ScanSearch :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('aiUpscale.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('aiUpscale.uploadHint') }}</p>
      <input ref="fileInputRef" type="file" accept="image/*" class="hidden" @change="onPick" />
    </div>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <section
      v-if="file && sourceUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ file.name }} · {{ sourceSize.width }}×{{ sourceSize.height }} ·
          {{ formatBytes(file.size) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('aiUpscale.clear') }}
        </button>
      </div>

      <p v-if="scaledNote" class="mb-3 text-xs text-amber-700 dark:text-amber-400">
        {{ scaledNote }}
      </p>
      <div class="flex min-h-[260px] items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40">
        <img :src="sourceUrl" alt="" class="max-h-[380px] max-w-full object-contain" />
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('aiUpscale.scaleHint', { w: sourceSize.width * 2, h: sourceSize.height * 2 }) }}
        </p>
        <button
          type="button"
          :disabled="busy"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('aiUpscale.processing') : t('aiUpscale.process') }}
        </button>
      </div>

      <div v-if="busy && stageText" class="mt-4 space-y-1.5">
        <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>{{ stageText }}</span>
          <span>{{ stagePercent }}%</span>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-500 transition-[width] duration-200 dark:bg-indigo-400"
            :style="{ width: `${stagePercent}%` }"
          ></div>
        </div>
      </div>

    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('aiUpscale.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {{ resultDimensions.width }}×{{ resultDimensions.height }}
      </p>
      <div class="mt-4 flex min-h-[240px] items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40">
        <img :src="resultUrl" alt="" class="max-h-[380px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <HandoffMenu source="image/aiUpscale" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('aiUpscale.download') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
