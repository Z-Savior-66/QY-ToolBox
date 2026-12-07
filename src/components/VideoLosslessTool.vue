<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ArrowDown, ArrowUp, Download, FileVideo, Play, Trash2, Zap } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName } from '@/utils/format'
import { losslessMerge, losslessTrim } from '@/utils/videoLossless'
import { probeVideo, type VideoInfo } from '@/utils/video'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

interface MergeItem {
  id: number
  file: File
  info: VideoInfo
  url: string
}

const isTrim = computed(() => props.feature !== 'losslessMerge')

const trimFile = ref<File | null>(null)
const trimInfo = ref<VideoInfo | null>(null)
const trimUrl = ref<string | null>(null)
const start = ref(0)
const end = ref(0)

const mergeItems = ref<MergeItem[]>([])
let mergeId = 1

const busy = ref(false)
const cancelled = ref(false)
const progress = ref(0)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const hasFiles = computed(() => (isTrim.value ? Boolean(trimFile.value) : mergeItems.value.length > 0))

function formatTime(value: number): string {
  const total = Math.max(0, value)
  const minutes = Math.floor(total / 60)
  const seconds = total - minutes * 60
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function reset() {
  if (trimUrl.value) URL.revokeObjectURL(trimUrl.value)
  trimUrl.value = null
  trimFile.value = null
  trimInfo.value = null
  for (const item of mergeItems.value) URL.revokeObjectURL(item.url)
  mergeItems.value = []
  start.value = 0
  end.value = 0
  errorText.value = ''
  progress.value = 0
  clearResult()
}

watch(
  () => props.feature,
  () => {
    if (!busy.value) reset()
  },
)

function isVideo(input: File): boolean {
  return /^video\//.test(input.type) || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(input.name)
}

async function addFiles(files: File[] | FileList) {
  if (busy.value) return
  const picked = Array.from(files).filter(isVideo)
  if (!picked.length) {
    errorText.value = t('lossless.unsupported')
    return
  }
  errorText.value = ''
  clearResult()

  if (isTrim.value) {
    const input = picked[0]
    try {
      const info = await probeVideo(input)
      if (trimUrl.value) URL.revokeObjectURL(trimUrl.value)
      trimFile.value = input
      trimInfo.value = info
      trimUrl.value = URL.createObjectURL(input)
      start.value = 0
      end.value = Math.round(info.duration * 10) / 10
    } catch {
      errorText.value = t('lossless.failed')
    }
    return
  }

  for (const input of picked) {
    try {
      const info = await probeVideo(input)
      mergeItems.value.push({
        id: mergeId++,
        file: input,
        info,
        url: URL.createObjectURL(input),
      })
    } catch {
      errorText.value = t('lossless.failed')
    }
  }
}

defineExpose({ addFiles })

const pickerRef = ref<HTMLInputElement | null>(null)

function pickFile() {
  if (!busy.value) pickerRef.value?.click()
}

function onPickerChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.length) void addFiles(input.files)
  input.value = ''
}

function removeItem(id: number) {
  const index = mergeItems.value.findIndex((item) => item.id === id)
  if (index === -1) return
  URL.revokeObjectURL(mergeItems.value[index].url)
  mergeItems.value.splice(index, 1)
}

function moveItem(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= mergeItems.value.length) return
  const [item] = mergeItems.value.splice(index, 1)
  mergeItems.value.splice(target, 0, item)
}

function clearFile() {
  if (busy.value) return
  reset()
}

const totalDuration = computed(() =>
  mergeItems.value.reduce((sum, item) => sum + item.info.duration, 0),
)

async function process() {
  if (busy.value) return
  if (!hasFiles.value) {
    errorText.value = t('lossless.noFile')
    return
  }
  if (!isTrim.value && mergeItems.value.length < 2) {
    errorText.value = t('lossless.mergeMin')
    return
  }
  busy.value = true
  cancelled.value = false
  progress.value = 0
  errorText.value = ''
  clearResult()

  try {
    const result = isTrim.value
      ? await losslessTrim(
          trimFile.value!,
          { start: Math.min(start.value, end.value), end: Math.max(start.value, end.value) },
          (value) => {
            progress.value = value
          },
        )
      : await losslessMerge(
          mergeItems.value.map((item) => item.file),
          {
            onProgress: (value) => {
              progress.value = value
            },
            shouldCancel: () => cancelled.value,
          },
        )

    resultBlob.value = result.blob
    resultUrl.value = URL.createObjectURL(result.blob)
    const extension = result.mime.includes('webm') ? 'webm' : result.mime.includes('matroska') ? 'mkv' : 'mp4'
    const base = isTrim.value
      ? `${getBaseName(trimFile.value?.name ?? '视频')}-无损剪切`
      : '无损合并'
    resultName.value = `${base}.${extension}`
    resultSize.value = result.blob.size
    progress.value = 1
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message !== 'CANCELLED') {
      errorText.value =
        message || t('lossless.failed')
    }
  } finally {
    busy.value = false
    cancelled.value = false
  }
}

function cancel() {
  cancelled.value = true
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  reset()
})
</script>

<template>
  <div class="space-y-5">
    <div
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center transition hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600"
      @click="pickFile"
      @dragover.prevent
      @drop.prevent="addFiles($event.dataTransfer?.files ?? [])"
    >
      <Zap :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('lossless.addFiles') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('lossless.addFilesHint') }}</p>
      <input
        ref="pickerRef"
        type="file"
        accept="video/*,.mkv,.mov,.m4v"
        :multiple="!isTrim"
        class="hidden"
        @change="onPickerChange"
      />
    </div>

    <section
      v-if="isTrim && trimFile && trimInfo"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ trimFile.name }} · {{ formatBytes(trimFile.size) }} ·
          {{ t('lossless.duration') }} {{ formatTime(trimInfo.duration) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('lossless.clearFile') }}
        </button>
      </div>

      <video
        v-if="trimUrl"
        :src="trimUrl"
        controls
        class="mb-4 max-h-[320px] w-full rounded-md bg-black"
      ></video>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('lossless.start') }}
          </span>
          <input
            v-model.number="start"
            type="number"
            min="0"
            :max="trimInfo.duration"
            step="0.1"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('lossless.end') }}
          </span>
          <input
            v-model.number="end"
            type="number"
            min="0"
            :max="trimInfo.duration"
            step="0.1"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
      </div>
    </section>

    <section
      v-if="!isTrim && mergeItems.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ mergeItems.length }} · {{ t('lossless.duration') }} {{ formatTime(totalDuration) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('lossless.clearFile') }}
        </button>
      </div>
      <ul class="space-y-2">
        <li
          v-for="(item, index) in mergeItems"
          :key="item.id"
          class="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-700"
        >
          <FileVideo :size="16" class="shrink-0 text-gray-400" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-gray-800 dark:text-gray-200">{{ item.file.name }}</p>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ formatBytes(item.file.size) }} · {{ formatTime(item.info.duration) }}
            </p>
          </div>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1 text-gray-400 hover:bg-gray-200 disabled:opacity-30 dark:hover:bg-gray-700"
            :disabled="busy || index === 0"
            :aria-label="t('lossless.moveUp')"
            @click="moveItem(index, -1)"
          >
            <ArrowUp :size="14" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1 text-gray-400 hover:bg-gray-200 disabled:opacity-30 dark:hover:bg-gray-700"
            :disabled="busy || index === mergeItems.length - 1"
            :aria-label="t('lossless.moveDown')"
            @click="moveItem(index, 1)"
          >
            <ArrowDown :size="14" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 dark:hover:bg-red-950/40"
            :disabled="busy"
            :aria-label="t('lossless.remove')"
            @click="removeItem(item.id)"
          >
            <Trash2 :size="14" />
          </button>
        </li>
      </ul>
    </section>

    <div v-if="busy" class="space-y-1.5" role="status" aria-live="polite">
      <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400">
        <span>{{ t('lossless.processing') }}</span>
        <span>{{ Math.round(progress * 100) }}%</span>
      </div>
      <div class="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
        <div
          class="h-full rounded-full bg-indigo-500 transition-[width] duration-200 dark:bg-indigo-400"
          :style="{ width: `${Math.round(progress * 100)}%` }"
        ></div>
      </div>
    </div>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <div v-if="hasFiles" class="flex flex-wrap items-start gap-x-4 gap-y-3">
      <p class="min-w-0 flex-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
        {{ isTrim ? t('lossless.trimHint') : t('lossless.mergeHint') }}
      </p>
      <button
        v-if="busy"
        type="button"
        class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="cancel"
      >
        {{ t('lossless.cancel') }}
      </button>
      <button
        v-else
        type="button"
        class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
        @click="process"
      >
        <Play :size="14" />
        {{ t('lossless.process') }}
      </button>
    </div>

    <section
      v-if="resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('lossless.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <video :src="resultUrl" controls class="mt-3 max-h-[360px] w-full rounded-md bg-black"></video>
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
          {{ t('lossless.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
