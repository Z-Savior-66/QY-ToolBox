<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Pause, Play, RotateCcw } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import {
  decodeAudioFile,
  drawWaveform,
  encodeWav,
  formatAudioTime,
  getAudioContext,
  reverseAudioBuffer,
} from '@/utils/audio'
import {
  AUDIO_FORMAT_META,
  convertAudio,
  isLossyFormat,
  type AudioOutputFormat,
} from '@/utils/audioConvert'
import { formatBytes, getBaseName } from '@/utils/format'

const { t } = useI18n()

const file = ref<File | null>(null)
const buffer = shallowRef<AudioBuffer | null>(null)
const errorText = ref('')
const isExporting = ref(false)
const isPlaying = ref(false)
const playProgress = ref(0)
/** 试听音量（0 = 静音，100 = 原始音量） */
const volume = ref(20)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)
const canvasRef = ref<HTMLCanvasElement | null>(null)

let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let rafId = 0
let playStartedAt = 0
let playOffset = 0

const formatOptions = computed(() => [
  { value: 'mp3', label: 'MP3' },
  { value: 'm4a', label: 'M4A' },
  { value: 'ogg', label: 'OGG' },
  { value: 'flac', label: 'FLAC' },
  { value: 'wav', label: 'WAV' },
])
const bitrateOptions = computed(() => [
  { value: 128, label: '128 kbps' },
  { value: 192, label: '192 kbps' },
  { value: 320, label: '320 kbps' },
])

const info = computed(() => {
  const buf = buffer.value
  if (!buf) return null
  return {
    duration: formatAudioTime(buf.duration),
    sampleRate: `${buf.sampleRate} Hz`,
    channels: buf.numberOfChannels > 1 ? t('audio.stereo') : t('audio.mono'),
    size: file.value ? formatBytes(file.value.size) : '',
  }
})

const progressPercent = computed(() => {
  const duration = buffer.value?.duration ?? 0
  return duration > 0 ? (playProgress.value / duration) * 100 : 0
})

function draw() {
  const canvas = canvasRef.value
  const buf = buffer.value
  if (!canvas || !buf) return
  drawWaveform(canvas, buf)
}

function clearFile() {
  if (isExporting.value) return
  stop()
  clearResult()
  file.value = null
  buffer.value = null
  playProgress.value = 0
  errorText.value = ''
}

async function load(input: File) {
  stop()
  errorText.value = ''
  clearResult()
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = reverseAudioBuffer(decoded)
    playProgress.value = 0
    await nextTick()
    draw()
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

function stopSource() {
  cancelAnimationFrame(rafId)
  rafId = 0
  if (source) {
    source.onended = null
    try {
      source.stop()
    } catch {
      // 已停止
    }
    source.disconnect()
    source = null
  }
  if (gainNode) {
    gainNode.disconnect()
    gainNode = null
  }
}

function stop() {
  stopSource()
  isPlaying.value = false
}

function tick() {
  const buf = buffer.value
  if (!buf || !isPlaying.value) return
  const elapsed = getAudioContext().currentTime - playStartedAt
  playProgress.value = Math.min(buf.duration, playOffset + elapsed)
  if (playProgress.value >= buf.duration - 0.02) {
    stop()
    playProgress.value = 0
    return
  }
  rafId = requestAnimationFrame(tick)
}

async function startPlayback(offset: number) {
  const buf = buffer.value
  if (!buf) return
  stopSource()
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') await ctx.resume()
  const src = ctx.createBufferSource()
  src.buffer = buf
  const gain = ctx.createGain()
  gain.gain.value = volume.value / 100
  src.connect(gain)
  gain.connect(ctx.destination)
  gainNode = gain
  src.onended = () => {
    if (source !== src) return
    stop()
    playProgress.value = 0
  }
  playOffset = Math.max(0, Math.min(offset, buf.duration - 0.02))
  playStartedAt = ctx.currentTime
  src.start(0, playOffset)
  source = src
  isPlaying.value = true
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(tick)
}

function togglePlay() {
  if (isPlaying.value) {
    stop()
    return
  }
  const duration = buffer.value?.duration ?? 0
  const offset = playProgress.value >= duration - 0.05 ? 0 : playProgress.value
  void startPlayback(offset)
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function setVolume(value: number) {
  if (!Number.isFinite(value)) return
  volume.value = Math.max(0, Math.min(100, Math.round(value)))
}

function onVolumeSlider(e: Event) {
  setVolume(Number((e.target as HTMLInputElement).value))
}

function onVolumeNumber(e: Event) {
  setVolume(Number((e.target as HTMLInputElement).value))
}

watch(volume, (value) => {
  if (gainNode) gainNode.gain.value = value / 100
})

function onSeek(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  playProgress.value = Math.max(0, Math.min(value, buffer.value?.duration ?? 0))
  if (isPlaying.value) void startPlayback(playProgress.value)
}

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

async function exportReverse() {
  const input = file.value
  const reversed = buffer.value
  if (!input || !reversed || isExporting.value) return
  stop()
  isExporting.value = true
  errorText.value = ''
  clearResult()
  try {
    const wav = encodeWav(reversed)
    const blob =
      format.value === 'wav'
        ? wav
        : await convertAudio(wav, {
            format: format.value,
            bitrate: bitrate.value,
          })
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-倒放.${AUDIO_FORMAT_META[format.value].extension}`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('audio.convertError')
  } finally {
    isExporting.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

function onResize() {
  draw()
}

onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  stop()
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone :disabled="isExporting" @file="load" />

    <section
      v-if="buffer && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.reverse') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }} · {{ info.duration }} · {{ info.sampleRate }} · {{ info.channels }} ·
            {{ info.size }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="isExporting"
          @click="clearFile"
        >
          {{ t('audio.clear') }}
        </button>
      </div>

      <div class="relative overflow-hidden rounded-md">
        <canvas
          ref="canvasRef"
          class="h-24 w-full bg-gray-100 dark:bg-gray-800/60"
          :aria-label="t('audio.reverse')"
          role="img"
        ></canvas>
        <div
          class="pointer-events-none absolute inset-y-0 w-px bg-indigo-600 dark:bg-indigo-300"
          :style="{ left: `${progressPercent}%` }"
        ></div>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="togglePlay"
        >
          <Pause v-if="isPlaying" :size="14" />
          <Play v-else :size="14" />
          {{ isPlaying ? t('audio.pause') : t('audio.play') }}
        </button>
        <input
          :value="playProgress"
          type="range"
          min="0"
          :max="buffer.duration"
          step="0.01"
          class="min-w-32 flex-1 accent-indigo-600"
          :aria-label="t('audio.playbackProgress')"
          @input="onSeek"
        />
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ formatAudioTime(playProgress) }} / {{ info.duration }}
        </span>
        <div
          class="flex shrink-0 items-center gap-2 border-l border-gray-200 pl-3 dark:border-gray-700"
          :title="t('audio.volumeHint')"
        >
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.volumeLabel') }}
          </span>
          <input
            :value="volume"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="isExporting"
            class="w-24 accent-indigo-600 disabled:opacity-50"
            :aria-label="t('audio.volumeLabel')"
            @input="onVolumeSlider"
          />
          <span class="flex items-center">
            <input
              :value="volume"
              type="number"
              min="0"
              max="100"
              step="1"
              :disabled="isExporting"
              class="w-9 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
              @focus="onNumberFocus"
              @input="onVolumeNumber"
            />
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </div>
      </div>

      <p v-if="errorText" class="mt-4 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-5 flex flex-wrap items-end gap-4">
        <div class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.outputFormat') }}
          </label>
          <SelectField
            :model-value="format"
            :options="formatOptions"
            :disabled="isExporting"
            @update:model-value="onFormatChange"
          />
        </div>
        <div v-if="isLossyFormat(format)" class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.bitrate') }}
          </label>
          <SelectField
            :model-value="bitrate"
            :options="bitrateOptions"
            :disabled="isExporting"
            @update:model-value="bitrate = Number($event)"
          />
        </div>
        <button
          type="button"
          :disabled="isExporting"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportReverse"
        >
          <LoaderCircle v-if="isExporting" :size="14" class="animate-spin" />
          <RotateCcw v-else :size="14" />
          {{ isExporting ? t('audio.exporting') : t('audio.reverseExport') }}
        </button>
      </div>
    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('audio.reverseResult') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <audio :src="resultUrl" controls class="w-full"></audio>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('audio.reverseDownload') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
