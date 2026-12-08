<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Pause, Play } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import {
  applyGain,
  decodeAudioFile,
  drawWaveform,
  encodeWav,
  formatAudioTime,
  getAudioContext,
} from '@/utils/audio'
import {
  AUDIO_FORMAT_META,
  convertAudio,
  isLossyFormat,
  type AudioOutputFormat,
} from '@/utils/audioConvert'
import { getBaseName } from '@/utils/format'

const { t } = useI18n()

const file = ref<File | null>(null)
const buffer = shallowRef<AudioBuffer | null>(null)
const errorText = ref('')
const isExporting = ref(false)
const isPlaying = ref(false)
/** 音量百分比（100 = 原始音量） */
const volume = ref(100)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const playProgress = ref(0)
let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let rafId = 0
let playStartTime = 0
let playStartOffset = 0
let wasPlayingBeforeSeek = false

const duration = computed(() => buffer.value?.duration ?? 0)
const playheadLeft = computed(() => {
  if (!duration.value) return '0%'
  return `${Math.min(100, Math.max(0, (playProgress.value / duration.value) * 100))}%`
})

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

function clearFile() {
  if (isExporting.value) return
  stop()
  file.value = null
  buffer.value = null
  playProgress.value = 0
  errorText.value = ''
}

async function load(input: File) {
  stop()
  errorText.value = ''
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = decoded
    playProgress.value = 0
    await nextTick()
    draw()
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

function draw() {
  const canvas = canvasRef.value
  const buf = buffer.value
  if (!canvas || !buf) return
  drawWaveform(canvas, buf)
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
  if (!isPlaying.value) return
  const ctx = getAudioContext()
  const next = playStartOffset + (ctx.currentTime - playStartTime)
  if (next >= duration.value) {
    playProgress.value = 0
    stop()
    return
  }
  playProgress.value = next
  rafId = requestAnimationFrame(tick)
}

async function startPlayback(offset: number) {
  const buf = buffer.value
  if (!buf || duration.value <= 0) return
  const from = Math.max(0, Math.min(offset, duration.value - 0.02))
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
    playProgress.value = 0
    stop()
  }
  src.start(0, from, Math.max(0.05, duration.value - from))
  source = src
  isPlaying.value = true
  playStartTime = ctx.currentTime
  playStartOffset = from
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(tick)
}

async function togglePlay() {
  if (isPlaying.value) {
    stop()
    return
  }
  const offset = playProgress.value >= duration.value - 0.05 ? 0 : playProgress.value
  await startPlayback(offset)
}

function onSeekPointerDown() {
  if (!isPlaying.value) return
  wasPlayingBeforeSeek = true
  stop()
}

function onSeekPointerUp() {
  if (!wasPlayingBeforeSeek) return
  wasPlayingBeforeSeek = false
  void startPlayback(playProgress.value)
}

function onSeekInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  playProgress.value = Math.max(0, Math.min(duration.value, value))
  if (isPlaying.value) void startPlayback(playProgress.value)
}

function setVolume(value: number) {
  if (!Number.isFinite(value)) return
  volume.value = Math.max(0, Math.min(200, Math.round(value)))
}

function onVolumeSlider(e: Event) {
  setVolume(Number((e.target as HTMLInputElement).value))
}

function onVolumeNumber(e: Event) {
  setVolume(Number((e.target as HTMLInputElement).value))
}

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
}

function onBitrateChange(value: string | number) {
  bitrate.value = Number(value)
}

/** 峰值标准化：把最大音量调整到约 -1 dBFS */
function normalizeVolume() {
  const buf = buffer.value
  if (!buf) return
  let peak = 0
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c)
    for (let i = 0; i < data.length; i++) {
      const value = Math.abs(data[i])
      if (value > peak) peak = value
    }
  }
  if (peak < 1e-6) return
  const targetPeak = Math.pow(10, -1 / 20)
  setVolume(Math.round(Math.min(2, targetPeak / peak) * 100))
}

/** 复制音频缓冲区，避免导出增益影响试听 */
function cloneBuffer(input: AudioBuffer): AudioBuffer {
  const ctx = getAudioContext()
  const copy = ctx.createBuffer(input.numberOfChannels, input.length, input.sampleRate)
  for (let c = 0; c < input.numberOfChannels; c++) {
    copy.copyToChannel(input.getChannelData(c), c)
  }
  return copy
}

async function exportVolume() {
  const input = file.value
  const buf = buffer.value
  if (!input || !buf || isExporting.value) return
  isExporting.value = true
  stop()
  errorText.value = ''
  try {
    let target = buf
    if (volume.value !== 100) {
      target = cloneBuffer(buf)
      applyGain(target, volume.value / 100)
    }
    const wav = encodeWav(target)
    const blob = await convertAudio(wav, { format: format.value, bitrate: bitrate.value })
    saveAs(blob, `${getBaseName(input.name)}-音量.${AUDIO_FORMAT_META[format.value].extension}`)
  } catch {
    errorText.value = t('audio.convertError')
  } finally {
    isExporting.value = false
  }
}

watch(volume, (value) => {
  if (gainNode) gainNode.gain.value = value / 100
})

onMounted(() => {
  window.addEventListener('resize', draw)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', draw)
  stop()
})
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone :disabled="isExporting" @file="load" />

    <section
      v-if="buffer"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.volume') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }} · {{ formatAudioTime(duration) }}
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
          :aria-label="t('audio.volume')"
          role="img"
        ></canvas>
        <div
          v-if="buffer"
          class="playhead pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-indigo-600 shadow-sm dark:bg-white dark:shadow-[0_0_5px_rgba(255,255,255,0.7)]"
          :style="{ left: playheadLeft }"
          aria-hidden="true"
        ></div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          :disabled="isExporting"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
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
          :max="duration"
          step="0.01"
          :disabled="isExporting"
          class="min-w-0 flex-1 accent-indigo-600 disabled:opacity-50"
          :aria-label="t('audio.playbackProgress')"
          @pointerdown="onSeekPointerDown"
          @pointerup="onSeekPointerUp"
          @input="onSeekInput"
        />
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ formatAudioTime(playProgress) }} / {{ formatAudioTime(duration) }}
        </span>
        <div
          class="flex shrink-0 items-center gap-2 border-l border-gray-200 pl-3 dark:border-gray-700"
          :title="t('audio.volumeOriginalHint')"
        >
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.volumeLabel') }}
          </span>
          <input
            :value="volume"
            type="range"
            min="0"
            max="200"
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
              max="200"
              step="1"
              :disabled="isExporting"
              class="w-9 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
              @focus="($event.target as HTMLInputElement).select()"
              @input="onVolumeNumber"
            />
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </div>
      </div>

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
            @update:model-value="onBitrateChange"
          />
        </div>
        <button
          type="button"
          :disabled="isExporting"
          :title="t('audio.normalizeHint')"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="normalizeVolume"
        >
          {{ t('audio.normalize') }}
        </button>
        <button
          type="button"
          :disabled="isExporting"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportVolume"
        >
          <LoaderCircle v-if="isExporting" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{ isExporting ? t('audio.exporting') : t('audio.export') }}
        </button>
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
