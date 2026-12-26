<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { saveAs } from 'file-saver'
import JSZip from 'jszip'
import { Download, LoaderCircle, Play } from 'lucide-vue-next'
import VideoDropZone from '@/components/VideoDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatAudioTime } from '@/utils/audio'
import { formatBytes, getBaseName } from '@/utils/format'
import {
  extractVideoFrames,
  probeVideo,
  type ExtractedVideoFrame,
  type VideoInfo,
} from '@/utils/video'

type FrameMode = 'interval' | 'count'
type FrameFormat = 'jpeg' | 'png'

interface FrameItem extends ExtractedVideoFrame {
  url: string
}

const { t } = useI18n()

const file = ref<File | null>(null)
const videoUrl = ref<string | null>(null)
const info = ref<VideoInfo | null>(null)
const frames = ref<FrameItem[]>([])
const errorText = ref('')
const busy = ref(false)
const zipping = ref(false)
const progress = ref(0)

const settings = reactive({
  start: 0,
  end: 0,
  mode: 'count' as FrameMode,
  interval: 2,
  count: 9,
  width: 0,
  format: 'jpeg' as FrameFormat,
})

const modeOptions = computed<{ value: FrameMode; label: string }[]>(() => [
  { value: 'count', label: t('video.framesByCount') },
  { value: 'interval', label: t('video.framesByInterval') },
])

const formatOptions = [
  { value: 'jpeg', label: 'JPEG' },
  { value: 'png', label: 'PNG' },
]

const widthOptions = computed(() => [
  { value: 0, label: t('video.framesOriginalWidth') },
  { value: 1920, label: '1920 px' },
  { value: 1280, label: '1280 px' },
  { value: 720, label: '720 px' },
])

const extension = computed(() => (settings.format === 'png' ? 'png' : 'jpg'))

function clearFrames() {
  for (const frame of frames.value) URL.revokeObjectURL(frame.url)
  frames.value = []
}

function revokeVideoUrl() {
  if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
  videoUrl.value = null
}

function resetForFeature() {
  clearFrames()
  errorText.value = ''
  progress.value = 0
}

async function loadFile(input: File) {
  if (busy.value) return
  errorText.value = ''
  clearFrames()
  revokeVideoUrl()
  const url = URL.createObjectURL(input)
  try {
    const probed = await probeVideo(input)
    file.value = input
    videoUrl.value = url
    info.value = probed
    settings.start = 0
    settings.end = Math.round(probed.duration * 100) / 100
  } catch {
    URL.revokeObjectURL(url)
    errorText.value = t('video.unsupported')
  }
}

function clearFile() {
  if (busy.value) return
  resetForFeature()
  revokeVideoUrl()
  file.value = null
  info.value = null
}

async function addFiles(files: File[]) {
  if (files.length) await loadFile(files[0])
}

defineExpose({ addFiles })

function onStartInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.start = Math.max(0, Math.min(value, settings.end - 0.04))
}

function onEndInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.end = Math.max(settings.start + 0.04, Math.min(value, info.value?.duration ?? value))
}

function syncStartInput(e: Event) {
  ;(e.target as HTMLInputElement).value = String(settings.start)
}

function syncEndInput(e: Event) {
  ;(e.target as HTMLInputElement).value = String(settings.end)
}

function onIntervalInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.interval = Math.max(0.04, Math.round(value * 100) / 100)
}

function onCountInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.count = Math.max(1, Math.min(300, Math.round(value)))
}

function frameName(frame: FrameItem, index: number): string {
  const base = file.value ? getBaseName(file.value.name) : '帧'
  return `${base}-${String(index + 1).padStart(3, '0')}-${frame.time.toFixed(2)}s.${extension.value}`
}

async function run() {
  const input = file.value
  if (!input || !info.value || busy.value) return
  busy.value = true
  progress.value = 0
  errorText.value = ''
  clearFrames()
  try {
    const extracted = await extractVideoFrames(
      input,
      {
        start: settings.start,
        end: settings.end,
        mode: settings.mode,
        interval: settings.interval,
        count: settings.count,
        width: settings.width,
        format: settings.format,
      },
      (value) => (progress.value = value),
    )
    frames.value = extracted.map((frame) => ({
      ...frame,
      url: URL.createObjectURL(frame.blob),
    }))
    progress.value = 1
  } catch {
    errorText.value = t('video.framesFailed')
  } finally {
    busy.value = false
  }
}

function downloadFrame(frame: FrameItem, index: number) {
  saveAs(frame.blob, frameName(frame, index))
}

async function downloadZip() {
  if (!frames.value.length || zipping.value) return
  zipping.value = true
  try {
    const zip = new JSZip()
    frames.value.forEach((frame, index) => zip.file(frameName(frame, index), frame.blob))
    const blob = await zip.generateAsync({ type: 'blob' })
    const base = file.value ? getBaseName(file.value.name) : '视频'
    saveAs(blob, `${base}-抽帧.zip`)
  } finally {
    zipping.value = false
  }
}

const handoffMeta = computed<HandoffMeta | null>(() =>
  frames.value.length ? { kind: 'image', count: frames.value.length } : null,
)

const buildHandoff = createBlobHandoffBuilder(
  'image',
  () =>
    frames.value.map((frame, index) => ({
      blob: frame.blob,
      name: frameName(frame, index),
    })),
  { emptyMessage: '没有可发送的帧' },
)

onBeforeUnmount(() => {
  clearFrames()
  revokeVideoUrl()
})
</script>

<template>
  <div class="space-y-5">
    <VideoDropZone :disabled="busy" @file="loadFile" />

    <section
      v-if="file && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ file.name }} · {{ formatAudioTime(info.duration) }} · {{ info.width }}×{{ info.height }}
          · {{ formatBytes(file.size) }}
        </p>
        <button
          type="button"
          :disabled="busy"
          class="clear-btn"
          @click="clearFile"
        >
          {{ t('video.clear') }}
        </button>
      </div>

      <div v-if="videoUrl" class="overflow-hidden rounded-md bg-black">
        <video
          :src="videoUrl"
          controls
          playsinline
          preload="metadata"
          class="max-h-[300px] w-full"
        ></video>
      </div>

      <p v-if="errorText" class="mt-4 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-5 flex flex-wrap items-end gap-4">
        <div class="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="sm:col-span-2">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.framesMode') }}
          </span>
          <SegmentedControl v-model="settings.mode" :options="modeOptions" :disabled="busy" />
        </div>
        <div>
          <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
            <span>{{ t('video.start') }}</span>
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ settings.start.toFixed(2) }} s</span>
          </label>
          <input
            :value="settings.start"
            type="number"
            min="0"
            :max="Math.max(0, settings.end - 0.04)"
            step="0.01"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @input="onStartInput"
            @change="syncStartInput"
          />
        </div>
        <div>
          <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
            <span>{{ t('video.end') }}</span>
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ settings.end.toFixed(2) }} s</span>
          </label>
          <input
            :value="settings.end"
            type="number"
            min="0.04"
            :max="Math.max(0.04, Math.round(info.duration * 100) / 100)"
            step="0.01"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @input="onEndInput"
            @change="syncEndInput"
          />
        </div>

        <div v-if="settings.mode === 'interval'">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.framesInterval') }}
          </label>
          <input
            :value="settings.interval"
            type="number"
            min="0.04"
            step="0.01"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @input="onIntervalInput"
          />
        </div>
        <div v-else>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.framesCount') }}
          </label>
          <input
            :value="settings.count"
            type="number"
            min="1"
            max="300"
            step="1"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @input="onCountInput"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.framesWidth') }}
          </label>
          <SelectField
            :model-value="settings.width"
            :options="widthOptions"
            :disabled="busy"
            @update:model-value="settings.width = Number($event)"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.framesFormat') }}
          </label>
          <SelectField
            :model-value="settings.format"
            :options="formatOptions"
            :disabled="busy"
            @update:model-value="settings.format = $event as FrameFormat"
          />
        </div>
        <div class="flex items-end sm:col-span-2 lg:col-span-4">
          <p class="mb-2 text-xs text-gray-500 dark:text-gray-400">{{ t('video.framesHint') }}</p>
        </div>
        </div>
        <button
          type="button"
          :disabled="busy"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="run"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('video.framesExtracting') : t('video.framesExtract') }}
        </button>
      </div>

      <div v-if="busy" class="mt-3 flex items-center gap-3">
        <div class="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            class="h-full rounded-full bg-indigo-600 transition-[width] dark:bg-indigo-400"
            :style="{ width: `${Math.round(progress * 100)}%` }"
          ></div>
        </div>
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ Math.round(progress * 100) }}%
        </span>
      </div>
    </section>

    <section
      v-if="frames.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('video.framesResult') }}
        </h2>
        <div class="flex items-center gap-2">
          <HandoffMenu source="video/frames" :meta="handoffMeta" :build="buildHandoff" />
          <button type="button" class="clear-btn" @click="clearFrames">
            {{ t('common.clearResult') }}
          </button>
          <button
            type="button"
            :disabled="zipping"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="downloadZip"
          >
            <LoaderCircle v-if="zipping" :size="14" class="animate-spin" />
            <Download v-else :size="14" />
            {{ t('video.framesDownloadZip') }}
          </button>
        </div>
      </div>
      <div class="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
        <figure
          v-for="(frame, index) in frames"
          :key="frame.url"
          class="group relative overflow-hidden rounded-md border border-gray-200 bg-black dark:border-gray-800"
        >
          <img :src="frame.url" alt="" class="aspect-video w-full object-contain" />
          <figcaption
            class="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-2 py-1 text-[11px] text-white"
          >
            <span class="tabular-nums">{{ formatAudioTime(frame.time) }}</span>
            <button
              type="button"
              class="rounded p-0.5 text-white/80 transition hover:bg-white/20 hover:text-white"
              :aria-label="t('video.download')"
              :title="t('video.download')"
              @click="downloadFrame(frame, index)"
            >
              <Download :size="12" />
            </button>
          </figcaption>
        </figure>
      </div>
    </section>
  </div>
</template>
