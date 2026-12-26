<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { Captions, Download, LoaderCircle, Play, Upload } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { formatAudioTime } from '@/utils/audio'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import {
  burnSubtitles,
  cueAt,
  decodeSubtitleText,
  drawSubtitle,
  parseSubtitles,
  SubtitleParseError,
  type SubtitleCue,
  type SubtitleStyle,
} from '@/utils/subtitle'
import { probeVideo, VideoCancelledError, type VideoInfo, type VideoQuality } from '@/utils/video'

const { t } = useI18n()

const videoFile = ref<File | null>(null)
const videoUrl = ref<string | null>(null)
const info = ref<VideoInfo | null>(null)
const subtitleFile = ref<File | null>(null)
const cues = ref<SubtitleCue[]>([])
const errorText = ref('')
const busy = ref(false)
const cancelled = ref(false)
const progress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const videoEl = ref<HTMLVideoElement | null>(null)
const previewCanvas = ref<HTMLCanvasElement | null>(null)
const videoInputRef = ref<HTMLInputElement | null>(null)
const subtitleInputRef = ref<HTMLInputElement | null>(null)
let previewRaf = 0

const format = ref<'mp4' | 'webm'>('mp4')
const quality = ref<VideoQuality>('high')
const keepAudio = ref(true)
const style = reactive<SubtitleStyle>({
  fontSize: 4.5,
  color: '#ffffff',
  outline: true,
  outlineColor: '#000000',
  backgroundOpacity: 35,
  position: 'bottom',
})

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

const positionOptions = computed(() => [
  { value: 'bottom', label: t('subtitle.positionBottom') },
  { value: 'middle', label: t('subtitle.positionMiddle') },
  { value: 'top', label: t('subtitle.positionTop') },
])

const canBurn = computed(
  () => Boolean(videoFile.value && cues.value.length) && !busy.value,
)

function isVideoFile(input: File): boolean {
  if (input.type.startsWith('video/')) return true
  return ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'].includes(getFileExt(input.name).toLowerCase())
}

function isSubtitleFile(input: File): boolean {
  return ['srt', 'vtt'].includes(getFileExt(input.name).toLowerCase())
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = null
  resultBlob.value = null
  resultName.value = ''
}

function revokeVideoUrl() {
  if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
  videoUrl.value = null
}

async function loadVideo(input: File) {
  if (!isVideoFile(input)) {
    errorText.value = t('subtitle.unsupportedVideo')
    return
  }
  clearResult()
  revokeVideoUrl()
  const url = URL.createObjectURL(input)
  try {
    const probed = await probeVideo(input)
    videoFile.value = input
    videoUrl.value = url
    info.value = probed
    keepAudio.value = probed.hasAudio
    errorText.value = ''
    await nextTick()
    renderPreview()
  } catch {
    URL.revokeObjectURL(url)
    errorText.value = t('subtitle.unsupportedVideo')
  }
}

async function loadSubtitle(input: File) {
  if (!isSubtitleFile(input)) {
    errorText.value = t('subtitle.unsupportedSubtitle')
    return
  }
  try {
    const parsed = parseSubtitles(decodeSubtitleText(await input.arrayBuffer()))
    cues.value = parsed
    subtitleFile.value = input
    errorText.value = ''
    renderPreview()
  } catch (error) {
    cues.value = []
    subtitleFile.value = null
    errorText.value =
      error instanceof SubtitleParseError
        ? t('subtitle.invalidSubtitle')
        : t('subtitle.unsupportedSubtitle')
  }
}

async function addFiles(files: File[] | FileList) {
  if (busy.value) return
  const list = Array.from(files)
  const video = list.find(isVideoFile)
  const subtitle = list.find(isSubtitleFile)
  if (video) await loadVideo(video)
  if (subtitle) {
    if (videoFile.value) await loadSubtitle(subtitle)
    else errorText.value = t('subtitle.selectVideoFirst')
  }
  if (!video && !subtitle && list.length) errorText.value = t('subtitle.unsupported')
}

defineExpose({ addFiles })

/** 接收跨工具流转的字幕：先载入字幕，之后再添加视频即可直接烧录 */
useHandoffTarget('video/subtitle', async (payload) => {
  if (busy.value) return
  const file = payload.files.find(isSubtitleFile)
  if (file) {
    await loadSubtitle(file)
    return
  }
  const text = payload.text ?? ''
  if (!text.trim()) return
  const suggested = payload.name || 'subtitle.srt'
  const ext = getFileExt(suggested).toLowerCase()
  const fileName =
    ext === 'srt' || ext === 'vtt'
      ? suggested
      : `${suggested.replace(/\.[^.]+$/, '') || 'subtitle'}.srt`
  await loadSubtitle(new File([text], fileName, { type: 'text/plain;charset=utf-8' }))
})

function onPickVideo(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.[0]) void addFiles(input.files)
  input.value = ''
}

function onPickSubtitle(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.[0]) void loadSubtitle(input.files[0])
  input.value = ''
}

function clearVideo() {
  if (busy.value) return
  stopPreviewLoop()
  revokeVideoUrl()
  videoFile.value = null
  info.value = null
  clearResult()
  errorText.value = ''
}

function clearSubtitle() {
  if (busy.value) return
  subtitleFile.value = null
  cues.value = []
  errorText.value = ''
  renderPreview()
}

function renderPreview() {
  const canvas = previewCanvas.value
  const video = videoEl.value
  if (!canvas || !video || !video.videoWidth) return
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const cue = cueAt(cues.value, video.currentTime)
  if (cue) drawSubtitle(ctx, cue.text, canvas.width, canvas.height, style)
}

function tickPreview() {
  const video = videoEl.value
  if (!video || video.paused) {
    previewRaf = 0
    return
  }
  renderPreview()
  previewRaf = requestAnimationFrame(tickPreview)
}

function startPreviewLoop() {
  if (previewRaf) return
  previewRaf = requestAnimationFrame(tickPreview)
}

function stopPreviewLoop() {
  cancelAnimationFrame(previewRaf)
  previewRaf = 0
  renderPreview()
}

watch(
  style,
  () => {
    renderPreview()
  },
  { deep: true },
)

async function burn() {
  if (!videoFile.value || !cues.value.length || busy.value) return
  busy.value = true
  cancelled.value = false
  progress.value = 0
  clearResult()
  errorText.value = ''
  try {
    const blob = await burnSubtitles(
      videoFile.value,
      cues.value,
      { ...style },
      {
        format: format.value,
        quality: quality.value,
        keepAudio: keepAudio.value,
      },
      (value) => (progress.value = value),
      () => cancelled.value,
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(videoFile.value.name)}-字幕.${format.value}`
    progress.value = 1
  } catch (error) {
    if (error instanceof VideoCancelledError) errorText.value = t('subtitle.cancelled')
    else errorText.value = t('subtitle.failed')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(previewRaf)
  revokeVideoUrl()
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <div
      v-if="!videoFile"
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center transition hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600"
      @click="videoInputRef?.click()"
      @dragover.prevent
      @drop.prevent="addFiles($event.dataTransfer?.files ?? [])"
    >
      <Captions :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('subtitle.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
          t('dropzone.click')
        }}</span>
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('subtitle.uploadHint') }}</p>
      <input
        ref="videoInputRef"
        type="file"
        accept="video/*,.mp4,.webm,.mov,.mkv,.m4v,.ogv"
        class="hidden"
        @change="onPickVideo"
      />
    </div>

    <p v-if="!videoFile && subtitleFile" class="text-sm text-gray-600 dark:text-gray-300">
      {{ t('subtitle.loadedHint', { name: subtitleFile.name, n: cues.length }) }}
    </p>

    <p v-if="errorText && !videoFile" class="text-sm text-red-700 dark:text-red-400">
      {{ errorText }}
    </p>

    <section
      v-if="videoFile"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <Captions :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ videoFile.name }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            <template v-if="info">
              {{ formatAudioTime(info.duration) }} · {{ info.width }}×{{ info.height }} ·
            </template>
            {{ formatBytes(videoFile.size) }}
          </p>
        </div>
        <button type="button" class="clear-btn" :disabled="busy" @click="clearVideo">
          {{ t('subtitle.clearVideo') }}
        </button>
      </div>

      <div class="relative overflow-hidden rounded-md bg-black">
        <video
          ref="videoEl"
          :src="videoUrl ?? undefined"
          controls
          playsinline
          preload="metadata"
          class="block w-full"
          @loadedmetadata="renderPreview"
          @play="startPreviewLoop"
          @pause="stopPreviewLoop"
          @ended="stopPreviewLoop"
          @seeked="renderPreview"
          @timeupdate="renderPreview"
        ></video>
        <canvas
          ref="previewCanvas"
          class="pointer-events-none absolute inset-0 h-full w-full"
        ></canvas>
      </div>

      <div class="mt-4">
        <div v-if="!subtitleFile" class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            :disabled="busy"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
            @click="subtitleInputRef?.click()"
          >
            <Upload :size="14" />
            {{ t('subtitle.selectSubtitle') }}
          </button>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('subtitle.subtitleHint') }}
          </span>
        </div>
        <div
          v-else
          class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-gray-50 px-3 py-2 dark:bg-gray-800/60"
        >
          <Captions :size="16" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-300">
            {{ subtitleFile.name }} ·
            {{ t('subtitle.cueCount', { n: cues.length }) }}
          </p>
          <button
            type="button"
            class="clear-btn"
            :disabled="busy"
            @click="clearSubtitle"
          >
            {{ t('subtitle.clearSubtitle') }}
          </button>
        </div>
        <input
          ref="subtitleInputRef"
          type="file"
          accept=".srt,.vtt,text/vtt,application/x-subrip"
          class="hidden"
          @change="onPickSubtitle"
        />
      </div>

      <div class="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <label class="block">
          <span class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
            <span>{{ t('subtitle.fontSize') }}</span>
            <span class="text-xs font-normal text-gray-500 dark:text-gray-400">{{ style.fontSize }}%</span>
          </span>
          <div class="flex h-[38px] items-center">
            <input
              v-model.number="style.fontSize"
              type="range"
              min="2"
              max="8"
              step="0.25"
              :disabled="busy"
              class="w-full accent-indigo-600"
            />
          </div>
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('subtitle.position') }}
          </span>
          <SelectField
            v-model="style.position"
            :options="positionOptions"
            :disabled="busy"
          />
        </label>
        <div>
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('subtitle.color') }}
          </span>
          <ColorPickerField v-model="style.color" :disabled="busy" />
        </div>
        <label class="block">
          <span class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
            <span>{{ t('subtitle.background') }}</span>
            <span class="text-xs font-normal text-gray-500 dark:text-gray-400">{{ style.backgroundOpacity }}%</span>
          </span>
          <div class="flex h-[38px] items-center">
            <input
              v-model.number="style.backgroundOpacity"
              type="range"
              min="0"
              max="100"
              step="5"
              :disabled="busy"
              class="w-full accent-indigo-600"
            />
          </div>
        </label>
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-x-6 gap-y-4">
        <div class="flex h-[38px] items-center gap-2">
          <ToggleSwitch v-model="style.outline" :disabled="busy" />
          <span class="text-sm text-gray-700 dark:text-gray-300">{{ t('subtitle.outline') }}</span>
        </div>
        <div v-if="style.outline" class="h-[38px] w-40">
          <ColorPickerField v-model="style.outlineColor" :disabled="busy" />
        </div>
        <div class="flex h-[38px] items-center gap-2">
          <ToggleSwitch v-model="keepAudio" :disabled="busy || !info?.hasAudio" />
          <span class="text-sm text-gray-700 dark:text-gray-300">{{ t('subtitle.keepAudio') }}</span>
        </div>
        <label class="block w-32">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('subtitle.format') }}
          </span>
          <SelectField v-model="format" :options="formatOptions" :disabled="busy" />
        </label>
        <label class="block w-40">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('subtitle.quality') }}
          </span>
          <SelectField v-model="quality" :options="qualityOptions" :disabled="busy" />
        </label>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-end gap-3">
        <button
          v-if="busy"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="cancelled = true"
        >
          {{ t('subtitle.cancel') }}
        </button>
        <button
          type="button"
          :disabled="!canBurn"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="burn"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('subtitle.burning') : t('subtitle.start') }}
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

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section
      v-if="resultBlob && resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Captions :size="17" />
          {{ t('subtitle.result') }}
        </h2>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('subtitle.download') }}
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
