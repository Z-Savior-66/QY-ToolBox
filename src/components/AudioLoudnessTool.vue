<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { applyGain, decodeAudioFile, encodeWav, formatAudioTime } from '@/utils/audio'
import { convertAudio, type AudioOutputFormat } from '@/utils/audioConvert'
import { formatBytes, getBaseName } from '@/utils/format'

const { t } = useI18n()

const file = ref<File | null>(null)
const buffer = shallowRef<AudioBuffer | null>(null)
const measured = ref<number | null>(null)
const targetLufs = ref(-14)
const analyzing = ref(false)
const busy = ref(false)
const progress = ref(0)
const errorText = ref('')
const format = ref<AudioOutputFormat>('mp3')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

let analyzeToken = 0

const targetOptions = computed(() => [
  { value: -14, label: t('audio.loudnessTargetStreaming') },
  { value: -16, label: t('audio.loudnessTargetPodcast') },
  { value: -23, label: t('audio.loudnessTargetBroadcast') },
])

const formatOptions = computed(() => [
  { value: 'mp3', label: 'MP3' },
  { value: 'flac', label: 'FLAC' },
  { value: 'wav', label: 'WAV' },
])

const peak = computed(() => {
  const audio = buffer.value
  if (!audio) return 0
  let max = 0
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel)
    for (let index = 0; index < data.length; index++) {
      const value = Math.abs(data[index])
      if (value > max) max = value
    }
  }
  return max
})

const peakDb = computed(() => (peak.value > 0 ? 20 * Math.log10(peak.value) : -Infinity))

/** 目标增益，受 0.98 峰值上限约束，避免削波 */
const appliedGainDb = computed(() => {
  if (measured.value === null) return 0
  const desired = 10 ** ((targetLufs.value - measured.value) / 20)
  const maxGain = peak.value > 0 ? 0.98 / peak.value : 1
  const linear = Math.max(0.0001, Math.min(desired, maxGain))
  return 20 * Math.log10(linear)
})

const gainLimited = computed(
  () => measured.value !== null && appliedGainDb.value < targetLufs.value - measured.value - 0.05,
)

const canExport = computed(
  () => Boolean(buffer.value) && measured.value !== null && !analyzing.value,
)

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (busy.value) return
  analyzeToken++
  file.value = null
  buffer.value = null
  measured.value = null
  analyzing.value = false
  errorText.value = ''
  progress.value = 0
  clearResult()
}

async function addFiles(files: File[] | FileList) {
  const input = Array.from(files)[0]
  if (!input || busy.value) return
  clearFile()
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = decoded
    void analyze(decoded)
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

defineExpose({ addFiles })

useHandoffTarget('audio/loudness', (payload) => addFiles(payload.files))

async function analyze(decoded: AudioBuffer) {
  const token = ++analyzeToken
  analyzing.value = true
  measured.value = null
  try {
    const { default: lufs } = await import('@audio/loudness-lufs')
    const channels = Array.from(
      { length: decoded.numberOfChannels },
      (_, channel) => decoded.getChannelData(channel),
    )
    if (token !== analyzeToken) return
    const value = lufs(channels, { fs: decoded.sampleRate })
    if (token !== analyzeToken) return
    measured.value = value
    if (value === null) errorText.value = t('audio.loudnessSilent')
  } catch {
    if (token === analyzeToken) errorText.value = t('audio.loudnessFailed')
  } finally {
    if (token === analyzeToken) analyzing.value = false
  }
}

async function exportAudio() {
  const input = file.value
  if (!input || !canExport.value || busy.value) return
  busy.value = true
  progress.value = 0
  errorText.value = ''
  clearResult()
  try {
    const processed = await decodeAudioFile(input)
    applyGain(processed, 10 ** (appliedGainDb.value / 20))
    const wav = encodeWav(processed)
    let blob: Blob = wav
    if (format.value !== 'wav') {
      blob = await convertAudio(
        wav,
        { format: format.value, bitrate: 192 },
        (value) => (progress.value = value),
      )
    }
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-响度归一化.${format.value}`
    resultSize.value = blob.size
    progress.value = 1
  } catch {
    errorText.value = t('audio.loudnessFailed')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  analyzeToken++
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone v-if="!file" :disabled="busy" @file="addFiles([$event])" />

    <section
      v-if="file"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ file.name }} · {{ formatBytes(file.size) }} ·
          {{ t('audio.duration') }} {{ formatAudioTime(buffer?.duration ?? 0) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('audio.clearFile') }}
        </button>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.loudnessMeasured') }}</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-100">
            {{ analyzing ? '—' : measured === null ? '—' : `${measured.toFixed(1)} LUFS` }}
          </p>
        </div>
        <div class="rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.loudnessPeak') }}</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-100">
            {{ Number.isFinite(peakDb) ? `${peakDb.toFixed(1)} dBFS` : '—' }}
          </p>
        </div>
        <div class="rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.loudnessGain') }}</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-100">
            {{ appliedGainDb > 0 ? '+' : '' }}{{ appliedGainDb.toFixed(1) }} dB
          </p>
        </div>
        <label class="block">
          <span class="mb-1.5 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.loudnessTarget') }}
          </span>
          <SelectField
            :model-value="targetLufs"
            :options="targetOptions"
            :disabled="busy"
            @update:model-value="targetLufs = Number($event)"
          />
        </label>
      </div>

      <p v-if="analyzing" class="mt-3 flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <LoaderCircle :size="14" class="animate-spin" />
        {{ t('audio.loudnessAnalyzing') }}
      </p>
      <p v-else-if="gainLimited" class="mt-3 text-xs text-amber-600 dark:text-amber-400">
        {{ t('audio.loudnessLimited') }}
      </p>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
        <label class="w-36">
          <span class="mb-1.5 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.outputFormat') }}
          </span>
          <SelectField
            :model-value="format"
            :options="formatOptions"
            :disabled="busy"
            @update:model-value="format = $event as AudioOutputFormat"
          />
        </label>
        <button
          type="button"
          :disabled="!canExport || busy"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="exportAudio"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{ busy ? t('audio.processing') : t('audio.loudnessExport') }}
        </button>
      </div>

      <div v-if="busy" class="mt-3 space-y-1">
        <div class="h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            class="h-full rounded-full bg-indigo-600 transition-[width] dark:bg-indigo-400"
            :style="{ width: `${Math.round(progress * 100)}%` }"
          ></div>
        </div>
        <p class="text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ Math.round(progress * 100) }}%
        </p>
      </div>
    </section>

    <section
      v-if="resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('audio.loudnessResult') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultSize) }}
      </p>
      <audio :src="resultUrl" controls class="mt-3 w-full"></audio>
      <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('audio.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
