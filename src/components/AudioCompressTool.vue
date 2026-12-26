<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { saveAs } from 'file-saver'
import { Download, LoaderCircle, Minimize2 } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { decodeAudioFile, formatAudioTime } from '@/utils/audio'
import {
  AUDIO_FORMAT_META,
  convertAudio,
  type AudioOutputFormat,
} from '@/utils/audioConvert'
import { compressionRatio, formatBytes, getBaseName } from '@/utils/format'

const { t } = useI18n()

const file = ref<File | null>(null)
const buffer = shallowRef<AudioBuffer | null>(null)
const errorText = ref('')
const isCompressing = ref(false)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(128)
/** 0 = 保持原始 */
const sampleRate = ref(0)
/** 0 = 保持原始 */
const channels = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const formatOptions = computed(() => [
  { value: 'mp3', label: 'MP3' },
  { value: 'm4a', label: 'M4A' },
  { value: 'ogg', label: 'OGG' },
])
const bitrateOptions = computed(() => [
  { value: 64, label: '64 kbps' },
  { value: 96, label: '96 kbps' },
  { value: 128, label: '128 kbps' },
  { value: 160, label: '160 kbps' },
  { value: 192, label: '192 kbps' },
  { value: 256, label: '256 kbps' },
  { value: 320, label: '320 kbps' },
])
const sampleRateOptions = computed(() => [
  { value: 0, label: t('audio.keepOriginal') },
  { value: 32000, label: '32 kHz' },
  { value: 44100, label: '44.1 kHz' },
  { value: 48000, label: '48 kHz' },
])
const channelOptions = computed(() => [
  { value: 0, label: t('audio.keepOriginal') },
  { value: 1, label: t('audio.mono') },
  { value: 2, label: t('audio.stereo') },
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

const estimatedSize = computed(() => {
  const duration = buffer.value?.duration ?? 0
  if (!duration) return 0
  return (duration * bitrate.value * 1000) / 8
})

const ratio = computed(() => {
  if (!file.value || !resultSize.value) return 0
  return compressionRatio(file.value.size, resultSize.value)
})

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (isCompressing.value) return
  clearResult()
  file.value = null
  buffer.value = null
  errorText.value = ''
}

async function load(input: File) {
  errorText.value = ''
  clearResult()
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = decoded
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

function applyPreset(preset: 'strong' | 'standard' | 'high') {
  if (preset === 'strong') {
    bitrate.value = 64
    sampleRate.value = 32000
    channels.value = 1
  } else if (preset === 'standard') {
    bitrate.value = 128
    sampleRate.value = 44100
    channels.value = 2
  } else {
    bitrate.value = 192
    sampleRate.value = 48000
    channels.value = 2
  }
}

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
  if (format.value === 'ogg') sampleRate.value = 48000
}

async function compress() {
  const input = file.value
  if (!input || isCompressing.value) return
  isCompressing.value = true
  errorText.value = ''
  clearResult()
  try {
    const blob = await convertAudio(input, {
      format: format.value,
      bitrate: bitrate.value,
      sampleRate: sampleRate.value || undefined,
      numberOfChannels: channels.value || undefined,
    })
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-压缩.${AUDIO_FORMAT_META[format.value].extension}`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('audio.convertError')
  } finally {
    isCompressing.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

useHandoffTarget('audio/compress', (payload) => {
  const first = payload.files[0]
  if (first) return load(first)
})
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone :disabled="isCompressing" @file="load" />

    <section
      v-if="buffer && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.compress') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }} · {{ info.duration }} · {{ info.sampleRate }} · {{ info.channels }} ·
            {{ info.size }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="isCompressing"
          @click="clearFile"
        >
          {{ t('audio.clear') }}
        </button>
      </div>

      <div class="mb-5 flex flex-wrap items-center gap-2">
        <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.compressPreset') }}</span>
        <button
          type="button"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="applyPreset('strong')"
        >
          {{ t('audio.compressStrong') }}
        </button>
        <button
          type="button"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="applyPreset('standard')"
        >
          {{ t('audio.compressStandard') }}
        </button>
        <button
          type="button"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="applyPreset('high')"
        >
          {{ t('audio.compressHigh') }}
        </button>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.outputFormat') }}
          </label>
          <SelectField
            :model-value="format"
            :options="formatOptions"
            :disabled="isCompressing"
            @update:model-value="onFormatChange"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.bitrate') }}
          </label>
          <SelectField
            :model-value="bitrate"
            :options="bitrateOptions"
            :disabled="isCompressing"
            @update:model-value="bitrate = Number($event)"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.sampleRate') }}
          </label>
          <SelectField
            :model-value="sampleRate"
            :options="sampleRateOptions"
            :disabled="isCompressing || format === 'ogg'"
            @update:model-value="sampleRate = Number($event)"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.channels') }}
          </label>
          <SelectField
            :model-value="channels"
            :options="channelOptions"
            :disabled="isCompressing"
            @update:model-value="channels = Number($event)"
          />
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.compressEstimate') }}：{{ formatBytes(estimatedSize) }}
            <span v-if="format === 'ogg'"> · {{ t('audio.oggSampleRate') }}</span>
          </p>
          <p v-if="errorText" class="mt-1 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>
        <button
          type="button"
          :disabled="isCompressing"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="compress"
        >
          <LoaderCircle v-if="isCompressing" :size="14" class="animate-spin" />
          <Minimize2 v-else :size="14" />
          {{ isCompressing ? t('audio.converting') : t('audio.compressStart') }}
        </button>
      </div>
    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('audio.compressResult') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <audio :src="resultUrl" controls class="w-full"></audio>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
          <span v-if="ratio > 0" class="text-green-700 dark:text-green-400">
            · {{ t('audio.compressSaved', { percent: ratio.toFixed(1) }) }}
          </span>
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('audio.compressDownload') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
