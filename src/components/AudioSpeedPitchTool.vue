<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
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
import { decodeAudioFile, encodeWav, formatAudioTime, getAudioContext } from '@/utils/audio'
import { processSpeedPitch } from '@/utils/audioEffects'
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
const processed = shallowRef<AudioBuffer | null>(null)
const errorText = ref('')
const isProcessing = ref(false)
const isExporting = ref(false)
const isPlaying = ref(false)
const speed = ref(1)
const semitones = ref(0)
const volume = ref(20)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)
const playProgress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultName = ref('')

let processedKey = ''
let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let rafId = 0
let playStartTime = 0
let playStartOffset = 0
let wasPlayingBeforeSeek = false

const duration = computed(() => buffer.value?.duration ?? 0)
const outputDuration = computed(
  () => processed.value?.duration ?? (duration.value ? duration.value / speed.value : 0),
)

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
  if (isProcessing.value || isExporting.value) return
  stop()
  clearResult()
  file.value = null
  buffer.value = null
  processed.value = null
  processedKey = ''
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
    buffer.value = markRaw(decoded)
    processed.value = null
    processedKey = ''
    playProgress.value = 0
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

/** 按当前速度/音调生成处理结果（带缓存） */
async function ensureProcessed(): Promise<AudioBuffer | null> {
  const buf = buffer.value
  if (!buf) return null
  const key = `${speed.value}:${semitones.value}`
  if (processed.value && processedKey === key) return processed.value
  isProcessing.value = true
  try {
    const result = await processSpeedPitch(buf, speed.value, semitones.value)
    processed.value = markRaw(result)
    processedKey = key
    return processed.value
  } finally {
    isProcessing.value = false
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
  if (!isPlaying.value) return
  const ctx = getAudioContext()
  const next = playStartOffset + (ctx.currentTime - playStartTime)
  if (next >= outputDuration.value) {
    playProgress.value = 0
    stop()
    return
  }
  playProgress.value = next
  rafId = requestAnimationFrame(tick)
}

async function startPlayback(offset: number) {
  const buf = processed.value
  const total = buf?.duration ?? 0
  if (!buf || total <= 0) return
  const from = Math.max(0, Math.min(offset, total - 0.02))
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
  src.start(0, from, Math.max(0.05, total - from))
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
  if (isProcessing.value) return
  const result = await ensureProcessed()
  if (!result) return
  await nextTick()
  const offset = playProgress.value >= outputDuration.value - 0.05 ? 0 : playProgress.value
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
  playProgress.value = Math.max(0, Math.min(outputDuration.value, value))
  if (isPlaying.value) void startPlayback(playProgress.value)
}

function setSpeed(value: number) {
  if (!Number.isFinite(value)) return
  speed.value = Math.round(Math.max(0.5, Math.min(2, value)) * 100) / 100
}

function onSpeedSlider(e: Event) {
  setSpeed(Number((e.target as HTMLInputElement).value))
}

function onSpeedNumber(e: Event) {
  setSpeed(Number((e.target as HTMLInputElement).value))
}

function setPitch(value: number) {
  if (!Number.isFinite(value)) return
  semitones.value = Math.max(-12, Math.min(12, Math.round(value)))
}

function onPitchSlider(e: Event) {
  setPitch(Number((e.target as HTMLInputElement).value))
}

function onPitchNumber(e: Event) {
  setPitch(Number((e.target as HTMLInputElement).value))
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

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
  clearResult()
}

function onBitrateChange(value: string | number) {
  bitrate.value = Number(value)
  clearResult()
}

async function exportAudio() {
  const input = file.value
  if (!input || isExporting.value) return
  isExporting.value = true
  stop()
  errorText.value = ''
  clearResult()
  try {
    const result = await ensureProcessed()
    if (!result) return
    const wav = encodeWav(result)
    const blob = await convertAudio(wav, { format: format.value, bitrate: bitrate.value })
    const name = `${getBaseName(input.name)}-变速变调.${AUDIO_FORMAT_META[format.value].extension}`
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

watch([speed, semitones], () => {
  stop()
  processed.value = null
  processedKey = ''
  playProgress.value = 0
  clearResult()
})

watch(volume, (value) => {
  if (gainNode) gainNode.gain.value = value / 100
})

onBeforeUnmount(stop)
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone :disabled="isExporting || isProcessing" @file="load" />

    <section
      v-if="buffer"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.speed') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }} · {{ formatAudioTime(duration) }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="isExporting || isProcessing"
          @click="clearFile"
        >
          {{ t('audio.clear') }}
        </button>
      </div>

      <div class="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.speedLabel') }}</span>
            <span class="flex items-center">
              <span class="group/numin inline-flex">
                <input
                  :value="speed"
                  type="number"
                  min="0.5"
                  max="2"
                  step="0.05"
                  :disabled="isExporting || isProcessing"
                  class="w-12 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                  @focus="($event.target as HTMLInputElement).select()"
                  @input="onSpeedNumber"
                />
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">x</span>
            </span>
          </label>
          <div class="flex h-[38px] items-center">
            <input
              :value="speed"
              type="range"
              min="0.5"
              max="2"
              step="0.05"
              :disabled="isExporting || isProcessing"
              class="w-full accent-indigo-600 disabled:opacity-50"
              @input="onSpeedSlider"
            />
          </div>
        </div>

        <div>
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.pitch') }}</span>
            <span class="flex items-center">
              <span class="group/numin inline-flex">
                <input
                  :value="semitones"
                  type="number"
                  min="-12"
                  max="12"
                  step="1"
                  :disabled="isExporting || isProcessing"
                  class="w-9 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                  @focus="($event.target as HTMLInputElement).select()"
                  @input="onPitchNumber"
                />
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.semitones') }}</span>
            </span>
          </label>
          <div class="flex h-[38px] items-center">
            <input
              :value="semitones"
              type="range"
              min="-12"
              max="12"
              step="1"
              :disabled="isExporting || isProcessing"
              class="w-full accent-indigo-600 disabled:opacity-50"
              @input="onPitchSlider"
            />
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          :disabled="isExporting || isProcessing"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="togglePlay"
        >
          <Pause v-if="isPlaying" :size="14" />
          <Play v-else :size="14" />
          {{ isProcessing ? t('audio.processing') : isPlaying ? t('audio.pause') : t('audio.play') }}
        </button>
        <input
          :value="playProgress"
          type="range"
          min="0"
          :max="outputDuration"
          step="0.01"
          :disabled="isExporting || isProcessing"
          class="min-w-0 flex-1 accent-indigo-600 disabled:opacity-50"
          :aria-label="t('audio.playbackProgress')"
          @pointerdown="onSeekPointerDown"
          @pointerup="onSeekPointerUp"
          @input="onSeekInput"
        />
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ formatAudioTime(playProgress) }} / {{ formatAudioTime(outputDuration) }}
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

      <div class="mt-5 flex flex-wrap items-end gap-4">
        <div class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.outputFormat') }}
          </label>
          <SelectField
            :model-value="format"
            :options="formatOptions"
            :disabled="isExporting || isProcessing"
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
            :disabled="isExporting || isProcessing"
            @update:model-value="onBitrateChange"
          />
        </div>
        <button
          type="button"
          :disabled="isExporting || isProcessing"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportAudio"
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
        <HandoffMenu source="audio/speed" :meta="handoffMeta" :build="buildHandoff" />
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
