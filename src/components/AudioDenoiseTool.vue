<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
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
import { processDenoise, processRnnoiseDenoise } from '@/utils/audioEffects'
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
/** 降噪强度（0~100） */
const strength = ref(50)
/** 降噪引擎：RNNoise 更适合人声，频谱降噪适合音乐/环境噪声 */
const engine = ref<'rnnoise' | 'spectral'>('spectral')
const volume = ref(20)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)
const playProgress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultName = ref('')

const canvasRef = ref<HTMLCanvasElement | null>(null)
let processedKey = ''
let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let rafId = 0
let playStartTime = 0
let playStartOffset = 0
let wasPlayingBeforeSeek = false

const duration = computed(() => buffer.value?.duration ?? 0)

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
const engineOptions = computed(() => [
  { value: 'rnnoise', label: t('audio.engineRnnoise') },
  { value: 'spectral', label: t('audio.engineSpectral') },
])
const engineHint = computed(() =>
  engine.value === 'rnnoise' ? t('audio.rnnoiseHint') : t('audio.denoiseHint'),
)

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

/** 按当前降噪强度生成处理结果（带缓存） */
async function ensureProcessed(): Promise<AudioBuffer | null> {
  const buf = buffer.value
  if (!buf) return null
  const key = `${engine.value}:${strength.value}`
  if (processed.value && processedKey === key) return processed.value
  isProcessing.value = true
  errorText.value = ''
  try {
    const result =
      engine.value === 'rnnoise'
        ? await processRnnoiseDenoise(buf, strength.value)
        : await processDenoise(buf, strength.value)
    processed.value = markRaw(result)
    processedKey = key
    return processed.value
  } catch {
    errorText.value = t('audio.denoiseError')
    return null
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
  if (next >= duration.value) {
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

function setStrength(value: number) {
  if (!Number.isFinite(value)) return
  strength.value = Math.max(0, Math.min(100, Math.round(value)))
}

function onStrengthSlider(e: Event) {
  setStrength(Number((e.target as HTMLInputElement).value))
}

function onStrengthNumber(e: Event) {
  setStrength(Number((e.target as HTMLInputElement).value))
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

function onEngineChange(value: string | number) {
  engine.value = value as 'rnnoise' | 'spectral'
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
    const name = `${getBaseName(input.name)}-降噪.${AUDIO_FORMAT_META[format.value].extension}`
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

watch([strength, engine], () => {
  stop()
  processed.value = null
  processedKey = ''
  playProgress.value = 0
  clearResult()
})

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
    <AudioDropZone :disabled="isExporting || isProcessing" @file="load" />

    <section
      v-if="buffer"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.denoise') }}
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

      <div class="relative overflow-hidden rounded-md">
        <canvas
          ref="canvasRef"
          class="h-24 w-full bg-gray-100 dark:bg-gray-800/60"
          :aria-label="t('audio.denoise')"
          role="img"
        ></canvas>
        <div
          v-if="buffer"
          class="playhead pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-indigo-600 shadow-sm dark:bg-white dark:shadow-[0_0_5px_rgba(255,255,255,0.7)]"
          :style="{ left: `${(playProgress / (duration || 1)) * 100}%` }"
          aria-hidden="true"
        ></div>
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-4">
        <div class="w-56">
          <label
            for="denoise-engine"
            class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {{ t('audio.denoiseEngine') }}
          </label>
          <SelectField
            id="denoise-engine"
            :model-value="engine"
            :options="engineOptions"
            :disabled="isExporting || isProcessing"
            @update:model-value="onEngineChange"
          />
        </div>
        <p class="max-w-xl flex-1 pb-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ engineHint }}
        </p>
      </div>

      <div class="mt-4">
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('audio.denoiseStrength') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="strength"
                type="number"
                min="0"
                max="100"
                step="1"
                :disabled="isExporting || isProcessing"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onStrengthNumber"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <input
          :value="strength"
          type="range"
          min="0"
          max="100"
          step="1"
          :disabled="isExporting || isProcessing"
          class="w-full accent-indigo-600 disabled:opacity-50"
          @input="onStrengthSlider"
        />
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('audio.strengthHint') }}</p>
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
          :max="duration"
          step="0.01"
          :disabled="isExporting || isProcessing"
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
        <HandoffMenu source="audio/denoise" :meta="handoffMeta" :build="buildHandoff" />
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
