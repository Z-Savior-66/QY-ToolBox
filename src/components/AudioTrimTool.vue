<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Pause, Play } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import {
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
import { formatBytes, getBaseName } from '@/utils/format'

const { t } = useI18n()

const file = ref<File | null>(null)
const buffer = shallowRef<AudioBuffer | null>(null)
const errorText = ref('')
const isExporting = ref(false)
const isPlaying = ref(false)
const start = ref(0)
const end = ref(0)
/** 淡入/淡出时长（秒） */
const fadeIn = ref(0)
const fadeOut = ref(0)
/** 试听音量（0 = 静音，100 = 原始音量） */
const volume = ref(20)
const format = ref<AudioOutputFormat>('wav')
const bitrate = ref(192)
const resultBlob = ref<Blob | null>(null)
const resultName = ref('')

const canvasRef = ref<HTMLCanvasElement | null>(null)
let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let fadeNode: GainNode | null = null

const duration = computed(() => buffer.value?.duration ?? 0)
/** 试听进度（相对裁剪区间起点，秒） */
const playProgress = ref(0)
const selectionDuration = computed(() => Math.max(0, end.value - start.value))
/** 波形图上的播放头位置 */
const playheadLeft = computed(() => {
  const total = duration.value
  if (!total) return '0%'
  const time = start.value + playProgress.value
  return `${Math.min(100, Math.max(0, (time / total) * 100))}%`
})
let rafId = 0
let playStartTime = 0
let playStartOffset = 0
let wasPlayingBeforeSeek = false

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

function clearResult() {
  resultBlob.value = null
  resultName.value = ''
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
  clearResult()
  errorText.value = ''
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = decoded
    start.value = 0
    end.value = decoded.duration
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
  drawWaveform(canvas, buf, { start: start.value, end: end.value })
}

/** 限制开始时间不晚于结束时间 */
function setStart(value: number) {
  if (!Number.isFinite(value)) return
  start.value = Math.max(0, Math.min(value, end.value - 0.1))
}

/** 限制结束时间不早于开始时间 */
function setEnd(value: number) {
  if (!Number.isFinite(value)) return
  end.value = Math.max(start.value + 0.1, Math.min(value, duration.value))
}

function onStartSlider(e: Event) {
  setStart(Number((e.target as HTMLInputElement).value))
}

function onEndSlider(e: Event) {
  setEnd(Number((e.target as HTMLInputElement).value))
}

function onStartNumber(e: Event) {
  setStart(Number((e.target as HTMLInputElement).value))
}

function onEndNumber(e: Event) {
  setEnd(Number((e.target as HTMLInputElement).value))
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

function selectAll() {
  start.value = 0
  end.value = duration.value
}

function setFadeIn(value: number) {
  if (!Number.isFinite(value)) return
  fadeIn.value = Math.max(0, Math.min(5, value))
}

function setFadeOut(value: number) {
  if (!Number.isFinite(value)) return
  fadeOut.value = Math.max(0, Math.min(5, value))
}

function onFadeInInput(e: Event) {
  setFadeIn(Number((e.target as HTMLInputElement).value))
}

function onFadeOutInput(e: Event) {
  setFadeOut(Number((e.target as HTMLInputElement).value))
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
  if (fadeNode) {
    fadeNode.disconnect()
    fadeNode = null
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

/** 播放进度计时 */
function tick() {
  if (!isPlaying.value) return
  const ctx = getAudioContext()
  const next = playStartOffset + (ctx.currentTime - playStartTime)
  if (next >= selectionDuration.value) {
    playProgress.value = 0
    stop()
    return
  }
  playProgress.value = next
  rafId = requestAnimationFrame(tick)
}

/** 从裁剪区间内的指定位置开始播放 */
async function startPlayback(offset: number) {
  const buf = buffer.value
  const total = selectionDuration.value
  if (!buf || total <= 0) return
  const from = Math.max(0, Math.min(offset, total - 0.02))
  stopSource()
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') await ctx.resume()
  const src = ctx.createBufferSource()
  src.buffer = buf
  const fade = ctx.createGain()
  const gain = ctx.createGain()
  gain.gain.value = volume.value / 100
  src.connect(fade)
  fade.connect(gain)
  gain.connect(ctx.destination)
  fadeNode = fade
  gainNode = gain

  const fadeInDuration = Math.min(fadeIn.value, total / 2)
  const fadeOutDuration = Math.min(fadeOut.value, total / 2)
  const now = ctx.currentTime
  const envelope = (position: number) => {
    let value = 1
    if (fadeInDuration > 0 && position < fadeInDuration) {
      value = Math.min(value, Math.max(0, position / fadeInDuration))
    }
    if (fadeOutDuration > 0 && position > total - fadeOutDuration) {
      value = Math.min(value, Math.max(0, (total - position) / fadeOutDuration))
    }
    return value
  }

  fade.gain.setValueAtTime(envelope(from), now)
  if (fadeInDuration > 0 && from < fadeInDuration) {
    fade.gain.linearRampToValueAtTime(1, now + (fadeInDuration - from))
  }
  if (fadeOutDuration > 0) {
    const fadeOutStart = total - fadeOutDuration
    if (from < fadeOutStart) {
      fade.gain.setValueAtTime(1, now + (fadeOutStart - from))
    }
    fade.gain.linearRampToValueAtTime(0, now + (total - from))
  }

  src.onended = () => {
    if (source !== src) return
    playProgress.value = 0
    stop()
  }
  src.start(0, start.value + from, Math.max(0.05, total - from))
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
  const total = selectionDuration.value
  const offset = playProgress.value >= total - 0.05 ? 0 : playProgress.value
  await startPlayback(offset)
}

/** 拖动进度条时先暂停，松开后从新位置继续 */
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
  playProgress.value = Math.max(0, Math.min(selectionDuration.value, value))
  // 键盘调整等直接重新定位
  if (isPlaying.value) void startPlayback(playProgress.value)
}

watch(volume, (value) => {
  if (gainNode) gainNode.gain.value = value / 100
})

watch([fadeIn, fadeOut], () => {
  if (isPlaying.value) void startPlayback(playProgress.value)
})

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
}

function onBitrateChange(value: string | number) {
  bitrate.value = Number(value)
}

/** 截取裁剪区间并应用淡入淡出，返回新的 AudioBuffer */
function renderTrimmedBuffer(): AudioBuffer | null {
  const buf = buffer.value
  if (!buf) return null
  const sampleRate = buf.sampleRate
  const startSample = Math.max(0, Math.floor(start.value * sampleRate))
  const endSample = Math.min(buf.length, Math.ceil(end.value * sampleRate))
  const length = Math.max(1, endSample - startSample)
  const ctx = getAudioContext()
  const output = ctx.createBuffer(buf.numberOfChannels, length, sampleRate)
  const fadeInSamples = Math.min(
    Math.round(fadeIn.value * sampleRate),
    Math.floor(length / 2),
  )
  const fadeOutSamples = Math.min(
    Math.round(fadeOut.value * sampleRate),
    Math.floor(length / 2),
  )

  for (let c = 0; c < buf.numberOfChannels; c++) {
    const sourceData = buf.getChannelData(c)
    const target = output.getChannelData(c)
    for (let i = 0; i < length; i++) {
      let gain = 1
      if (fadeInSamples > 0 && i < fadeInSamples) {
        gain = Math.min(gain, i / fadeInSamples)
      }
      if (fadeOutSamples > 0 && i >= length - fadeOutSamples) {
        gain = Math.min(gain, (length - i) / fadeOutSamples)
      }
      target[i] = sourceData[startSample + i] * gain
    }
  }
  return output
}

async function exportTrim() {
  const input = file.value
  if (!input || isExporting.value) return
  isExporting.value = true
  stop()
  clearResult()
  errorText.value = ''
  try {
    // 音量仅作用于试听，导出保持原音量
    let blob: Blob
    if (fadeIn.value > 0 || fadeOut.value > 0) {
      const rendered = renderTrimmedBuffer()
      if (!rendered) throw new Error('裁剪失败')
      blob = await convertAudio(encodeWav(rendered), {
        format: format.value,
        bitrate: bitrate.value,
      })
    } else {
      blob = await convertAudio(input, {
        format: format.value,
        bitrate: bitrate.value,
        trim: { start: start.value, end: end.value },
      })
    }
    const name = `${getBaseName(input.name)}-裁剪.${AUDIO_FORMAT_META[format.value].extension}`
    saveAs(blob, name)
    resultBlob.value = blob
    resultName.value = name
  } catch {
    errorText.value = t('audio.convertError')
  } finally {
    isExporting.value = false
  }
}

const handoffMeta: HandoffMeta = { kind: 'audio', count: 1 }

const buildHandoff = createBlobHandoffBuilder('audio', () => resultBlob.value, {
  name: () => resultName.value,
})

watch([start, end, fadeIn, fadeOut, format, bitrate], clearResult)

watch([start, end], () => {
  if (isPlaying.value) stop()
  playProgress.value = 0
  draw()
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
            {{ t('audio.trim') }}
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
          :aria-label="t('audio.trim')"
          role="img"
        ></canvas>
        <!-- 试听播放头 -->
        <div
          v-if="buffer"
          class="playhead pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-indigo-600 shadow-sm dark:bg-white dark:shadow-[0_0_5px_rgba(255,255,255,0.7)]"
          :style="{ left: playheadLeft }"
          aria-hidden="true"
        ></div>
      </div>

      <div class="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.startTime') }}</span>
            <span class="flex items-center">
              <input
                :value="start"
                type="number"
                min="0"
                :max="end"
                step="0.1"
                :disabled="isExporting"
                class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onStartNumber"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
            </span>
          </label>
          <input
            :value="start"
            type="range"
            min="0"
            :max="duration"
            step="0.1"
            :disabled="isExporting"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="onStartSlider"
          />
        </div>

        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.endTime') }}</span>
            <span class="flex items-center">
              <input
                :value="end"
                type="number"
                min="0"
                :max="duration"
                step="0.1"
                :disabled="isExporting"
                class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onEndNumber"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
            </span>
          </label>
          <input
            :value="end"
            type="range"
            min="0"
            :max="duration"
            step="0.1"
            :disabled="isExporting"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="onEndSlider"
          />
        </div>
      </div>

      <div class="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.fadeIn') }}</span>
            <span class="flex items-center">
              <input
                :value="fadeIn"
                type="number"
                min="0"
                max="5"
                step="0.1"
                :disabled="isExporting"
                class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onFadeInInput"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
            </span>
          </label>
          <input
            :value="fadeIn"
            type="range"
            min="0"
            max="5"
            step="0.1"
            :disabled="isExporting"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="onFadeInInput"
          />
        </div>

        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.fadeOut') }}</span>
            <span class="flex items-center">
              <input
                :value="fadeOut"
                type="number"
                min="0"
                max="5"
                step="0.1"
                :disabled="isExporting"
                class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onFadeOutInput"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
            </span>
          </label>
          <input
            :value="fadeOut"
            type="range"
            min="0"
            max="5"
            step="0.1"
            :disabled="isExporting"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="onFadeOutInput"
          />
        </div>
      </div>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('audio.fadeHint') }}</p>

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
          :max="selectionDuration"
          step="0.01"
          :disabled="isExporting"
          class="min-w-0 flex-1 accent-indigo-600 disabled:opacity-50"
          :aria-label="t('audio.playbackProgress')"
          @pointerdown="onSeekPointerDown"
          @pointerup="onSeekPointerUp"
          @input="onSeekInput"
        />
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ formatAudioTime(playProgress) }} / {{ formatAudioTime(selectionDuration) }}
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
              @focus="($event.target as HTMLInputElement).select()"
              @input="onVolumeNumber"
            />
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </div>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          :disabled="isExporting"
          class="inline-flex shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="selectAll"
        >
          {{ t('audio.selectAll') }}
        </button>
        <span class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('audio.selection') }}：{{ formatAudioTime(start) }} - {{ formatAudioTime(end) }}
        </span>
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
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportTrim"
        >
          <LoaderCircle v-if="isExporting" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{ isExporting ? t('audio.exporting') : t('audio.export') }}
        </button>
      </div>
    </section>

    <section
      v-if="resultBlob"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultBlob.size) }}
        </p>
        <HandoffMenu source="audio/trim" :meta="handoffMeta" :build="buildHandoff" />
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
