<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { Circle, Download, LoaderCircle, MonitorPlay, Square, Video } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { downloadBlob } from '@/utils/office/common'
import { formatBytes } from '@/utils/format'
import {
  isScreenRecordingSupported,
  startScreenRecording,
  type ScreenRecordQuality,
  type ScreenRecording,
  type ScreenRecordingSession,
} from '@/utils/screenRecord'
import { convertVideo } from '@/utils/video'

const { t } = useI18n()

const supported = isScreenRecordingSupported()
const mic = ref(true)
const systemAudio = ref(true)
const quality = ref<ScreenRecordQuality>('medium')
const recording = ref(false)
const elapsed = ref(0)
const result = ref<ScreenRecording | null>(null)
const resultUrl = ref('')
const resultBase = ref('')
const converted = ref<Blob | null>(null)
const convertedUrl = ref('')
const converting = ref(false)
const convertProgress = ref(0)
const errorText = ref('')
const warningText = ref('')
const previewRef = ref<HTMLVideoElement | null>(null)
const stream = ref<MediaStream | null>(null)

let session: ScreenRecordingSession | null = null
let timer: ReturnType<typeof setInterval> | null = null
let startedAt = 0

const qualityOptions = computed(() => [
  { value: 'low' as const, label: t('office.record.qualityLow') },
  { value: 'medium' as const, label: t('office.record.qualityMedium') },
  { value: 'high' as const, label: t('office.record.qualityHigh') },
])

const clock = computed(() => {
  const total = elapsed.value
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
})

function startTimer() {
  startedAt = Date.now()
  elapsed.value = 0
  timer = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 500)
}

function stopTimer() {
  if (timer) clearInterval(timer)
  timer = null
}

function timestamp(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function clearConverted() {
  if (convertedUrl.value) URL.revokeObjectURL(convertedUrl.value)
  convertedUrl.value = ''
  converted.value = null
  convertProgress.value = 0
}

function clearResult() {
  if (recording.value) return
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = ''
  result.value = null
  resultBase.value = ''
  errorText.value = ''
  warningText.value = ''
  clearConverted()
}

async function start() {
  if (!supported || recording.value) return
  clearResult()
  try {
    const created = await startScreenRecording({
      mic: mic.value,
      systemAudio: systemAudio.value,
      quality: quality.value,
    })
    session = created
    stream.value = created.stream
    if (mic.value && !created.micActive) warningText.value = t('office.record.micUnavailable')
    recording.value = true
    startTimer()
    created.onEnded(() => {
      if (session) void stop()
    })
    await nextTick()
    if (previewRef.value) {
      previewRef.value.srcObject = created.stream
      void previewRef.value.play().catch(() => undefined)
    }
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    errorText.value =
      name === 'NotAllowedError' ? t('office.record.permissionDenied') : t('office.record.failed')
  }
}

async function stop() {
  const current = session
  if (!current) return
  session = null
  recording.value = false
  stopTimer()
  stream.value = null
  if (previewRef.value) previewRef.value.srcObject = null
  try {
    const output = await current.stop()
    result.value = output
    resultBase.value = `${t('office.record.filePrefix')}-${timestamp()}`
    resultUrl.value = URL.createObjectURL(output.blob)
  } catch {
    errorText.value = t('office.record.failed')
  }
}

function download() {
  if (!result.value) return
  downloadBlob(result.value.blob, `${resultBase.value}.${result.value.extension}`)
}

async function convertToMp4() {
  if (!result.value || converting.value) return
  converting.value = true
  convertProgress.value = 0
  errorText.value = ''
  try {
    const blob = await convertVideo(
      result.value.blob,
      { format: 'mp4', codec: 'avc', quality: 'high', keepAudio: true },
      (value) => (convertProgress.value = value),
    )
    converted.value = blob
    if (convertedUrl.value) URL.revokeObjectURL(convertedUrl.value)
    convertedUrl.value = URL.createObjectURL(blob)
  } catch {
    errorText.value = t('office.record.convertFailed')
  } finally {
    converting.value = false
  }
}

function downloadConverted() {
  if (converted.value) downloadBlob(converted.value, `${resultBase.value}.mp4`)
}

onBeforeUnmount(() => {
  stopTimer()
  session?.dispose()
  session = null
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  if (convertedUrl.value) URL.revokeObjectURL(convertedUrl.value)
})
</script>

<template>
  <div class="space-y-5">
    <p
      v-if="!supported"
      class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
    >
      {{ t('office.record.unsupported') }}
    </p>

    <section
      v-else-if="!result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <template v-if="recording">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="inline-flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-gray-100">
            <Circle :size="12" class="animate-pulse fill-red-500 text-red-500" />
            {{ t('office.record.recording') }}
            <span class="font-mono tabular-nums text-gray-600 dark:text-gray-300">{{ clock }}</span>
          </p>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
            @click="stop"
          >
            <Square :size="13" class="fill-current" />
            {{ t('office.record.stop') }}
          </button>
        </div>
        <video
          ref="previewRef"
          muted
          playsinline
          class="mt-4 max-h-[420px] w-full rounded-md border border-gray-200 bg-black dark:border-gray-800"
        ></video>
        <p v-if="warningText" class="mt-3 text-sm text-amber-700 dark:text-amber-400">
          {{ warningText }}
        </p>
      </template>

      <template v-else>
        <div class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:gap-x-12">
          <label class="block sm:w-72">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.record.quality') }}
            </span>
            <SelectField
              :model-value="quality"
              :options="qualityOptions"
              @update:model-value="quality = $event as ScreenRecordQuality"
            />
          </label>
          <div>
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.record.mic') }}
            </span>
            <div class="flex h-[38px] items-center">
              <ToggleSwitch v-model="mic" />
            </div>
          </div>
          <div>
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.record.systemAudio') }}
            </span>
            <div class="flex h-[38px] items-center">
              <ToggleSwitch v-model="systemAudio" />
            </div>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('office.record.hint') }}</p>
            <p v-if="errorText" class="mt-1 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
            @click="start"
          >
            <MonitorPlay :size="15" />
            {{ t('office.record.start') }}
          </button>
        </div>
      </template>
    </section>

    <section
      v-if="result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <Video :size="17" />
          {{ t('office.record.result') }}
        </h2>
        <div class="flex flex-wrap items-center gap-3">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('office.record.duration') }} {{ clock }} · {{ formatBytes(result.blob.size) }}
          </p>
          <button
            type="button"
            class="clear-btn"
            :disabled="converting"
            @click="clearResult"
          >
            {{ t('office.record.clear') }}
          </button>
        </div>
      </div>

      <video
        :src="resultUrl"
        controls
        playsinline
        class="mt-3 max-h-[420px] w-full rounded-md border border-gray-200 bg-black dark:border-gray-800"
      ></video>

      <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          v-if="result.extension !== 'mp4'"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          :disabled="converting"
          @click="convertToMp4"
        >
          <LoaderCircle v-if="converting" :size="14" class="animate-spin" />
          <Video v-else :size="14" />
          {{ converting ? t('office.record.converting') : t('office.record.convert') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('office.record.download') }}
        </button>
      </div>

      <div v-if="converting" class="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
        <div
          class="h-full rounded-full bg-indigo-500 transition-[width] duration-200 dark:bg-indigo-400"
          :style="{ width: `${Math.round(convertProgress * 100)}%` }"
        ></div>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      <p v-if="warningText" class="mt-3 text-sm text-amber-700 dark:text-amber-400">{{ warningText }}</p>

      <div v-if="convertedUrl" class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4 dark:border-gray-800">
        <p class="text-sm text-gray-600 dark:text-gray-300">{{ t('office.record.mp4Ready') }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="downloadConverted"
        >
          <Download :size="14" />
          {{ t('office.record.downloadMp4') }}
        </button>
      </div>
    </section>
  </div>
</template>
