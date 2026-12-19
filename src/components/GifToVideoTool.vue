<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, Film, LoaderCircle, Play } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { formatAudioTime } from '@/utils/audio'
import { formatBytes, getBaseName } from '@/utils/format'
import { probeGif, type GifInfo } from '@/utils/gifCrop'
import {
  GIF_VIDEO_MAX_SECONDS,
  GifVideoError,
  gifToVideo,
  type GifVideoErrorCode,
} from '@/utils/gifToVideo'
import type { VideoQuality } from '@/utils/video'

const { t } = useI18n()

const file = ref<File | null>(null)
const fileUrl = ref<string | null>(null)
const info = ref<GifInfo | null>(null)
const errorText = ref('')
const busy = ref(false)
const progress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)

const format = ref<'mp4' | 'webm'>('mp4')
const quality = ref<VideoQuality>('high')
const repeat = ref('1')
const background = ref('#ffffff')

const formatOptions = [
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
]

const qualityOptions = computed(() => [
  { value: 'low', label: t('video.low') },
  { value: 'medium', label: t('video.medium') },
  { value: 'high', label: t('video.high') },
  { value: 'very-high', label: t('video.veryHigh') },
])

const repeatOptions = [1, 2, 3, 5, 10].map((value) => ({
  value: String(value),
  label: t('gifVideo.repeatCount', { n: value }),
}))

const backgroundOptions = computed(() => [
  { value: '#ffffff', label: t('gifVideo.white') },
  { value: '#000000', label: t('gifVideo.black') },
])

const totalDuration = computed(
  () => (info.value?.duration ?? 0) * Math.max(1, Number(repeat.value)),
)
const tooLong = computed(() => totalDuration.value > GIF_VIDEO_MAX_SECONDS)
const canProcess = computed(() => Boolean(file.value) && !busy.value && !tooLong.value)

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = null
  resultBlob.value = null
  resultName.value = ''
}

function clearFile() {
  if (busy.value) return
  clearResult()
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  fileUrl.value = null
  file.value = null
  info.value = null
  errorText.value = ''
  progress.value = 0
}

function isGif(input: File): boolean {
  return input.type === 'image/gif' || /\.gif$/i.test(input.name)
}

async function addFiles(files: File[] | FileList) {
  if (busy.value) return
  const input = Array.from(files)[0]
  if (!input) return
  if (!isGif(input)) {
    errorText.value = t('gifVideo.unsupported')
    return
  }
  clearFile()
  try {
    info.value = await probeGif(input)
    file.value = input
    fileUrl.value = URL.createObjectURL(input)
  } catch {
    errorText.value = t('gifVideo.invalid')
  }
}

defineExpose({ addFiles })

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.length) void addFiles(input.files)
  input.value = ''
}

function mapError(code: GifVideoErrorCode) {
  if (code === 'frames') errorText.value = t('gifVideo.tooManyFrames')
  else if (code === 'duration') errorText.value = t('gifVideo.tooLong')
  else if (code === 'invalid') errorText.value = t('gifVideo.invalid')
  else errorText.value = t('gifVideo.encodeFailed')
}

async function process() {
  const input = file.value
  if (!input || !canProcess.value) return
  busy.value = true
  progress.value = 0
  errorText.value = ''
  clearResult()
  try {
    const blob = await gifToVideo(
      input,
      {
        format: format.value,
        quality: quality.value,
        repeat: Number(repeat.value),
        background: background.value,
      },
      (value) => (progress.value = value),
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}.${format.value}`
    progress.value = 1
  } catch (error) {
    mapError(error instanceof GifVideoError ? error.code : 'encode')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  clearResult()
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
      <Film :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('gifVideo.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('gifVideo.uploadHint') }}</p>
      <input
        ref="fileInputRef"
        type="file"
        accept="image/gif,.gif"
        class="hidden"
        @change="onPick"
      />
    </div>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <section
      v-if="file && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <Film :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ file.name }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ formatBytes(file.size) }} · {{ info.width }}×{{ info.height }} ·
            {{ t('gifVideo.frames', { n: info.frameCount }) }}
          </p>
        </div>
        <button type="button" class="clear-btn" :disabled="busy" @click="clearFile">
          {{ t('gifVideo.clear') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div
          class="flex min-h-[220px] items-center justify-center overflow-hidden rounded-md border border-gray-200 p-3 dark:border-gray-800"
          :style="{ backgroundColor: background }"
        >
          <img
            v-if="fileUrl"
            :src="fileUrl"
            alt=""
            class="max-h-[320px] max-w-full object-contain"
          />
        </div>

        <div class="space-y-4">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifVideo.format') }}
            </span>
            <SelectField v-model="format" :options="formatOptions" :disabled="busy" />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifVideo.quality') }}
            </span>
            <SelectField v-model="quality" :options="qualityOptions" :disabled="busy" />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifVideo.repeat') }}
            </span>
            <SelectField v-model="repeat" :options="repeatOptions" :disabled="busy" />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('gifVideo.background') }}
            </span>
            <SelectField v-model="background" :options="backgroundOptions" :disabled="busy" />
          </label>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('gifVideo.duration', { duration: formatAudioTime(totalDuration) }) }}
          </p>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          :disabled="!canProcess"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('gifVideo.processing') : t('gifVideo.start') }}
        </button>
      </div>

      <div v-if="busy" class="mt-4 flex items-center gap-3">
        <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-600 transition-[width] duration-200"
            :style="{ width: `${Math.round(progress * 100)}%` }"
          ></div>
        </div>
        <span class="w-10 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ Math.round(progress * 100) }}%
        </span>
      </div>

      <p v-if="tooLong" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ t('gifVideo.tooLong') }}
      </p>
      <p v-else-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ errorText }}
      </p>
    </section>

    <section
      v-if="resultBlob && resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Film :size="17" />
          {{ t('gifVideo.result') }}
        </h2>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('gifVideo.download') }}
        </button>
      </div>
      <video
        :src="resultUrl"
        controls
        playsinline
        class="max-h-[360px] w-full rounded-md bg-black"
      ></video>
      <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultBlob.size) }}
      </p>
    </section>
  </div>
</template>
