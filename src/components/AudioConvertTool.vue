<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { saveAs } from 'file-saver'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { decodeAudioFile, formatAudioTime } from '@/utils/audio'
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
const isConverting = ref(false)
const outputFormat = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)
/** 0 = 保持原始 */
const sampleRate = ref(0)
/** 0 = 保持原始 */
const channels = ref(0)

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
const sampleRateOptions = computed(() => [
  { value: 0, label: t('audio.keepOriginal') },
  { value: 44100, label: '44.1 kHz' },
  { value: 48000, label: '48 kHz' },
])
const channelOptions = computed(() => [
  { value: 0, label: t('audio.keepOriginal') },
  { value: 1, label: t('audio.mono') },
  { value: 2, label: t('audio.stereo') },
])

async function load(input: File) {
  errorText.value = ''
  isConverting.value = false
  try {
    const decoded = await decodeAudioFile(input)
    file.value = input
    buffer.value = decoded
  } catch {
    errorText.value = t('audio.decodeError')
  }
}

useHandoffTarget('audio/format', (payload) => {
  const first = payload.files[0]
  if (first) return load(first)
})

function onFormatChange(value: string | number) {
  outputFormat.value = value as AudioOutputFormat
  // Opus 在 OGG 容器中固定使用 48kHz
  if (outputFormat.value === 'ogg') sampleRate.value = 48000
}

function onBitrateChange(value: string | number) {
  bitrate.value = Number(value)
}

function onSampleRateChange(value: string | number) {
  sampleRate.value = Number(value)
}

function onChannelsChange(value: string | number) {
  channels.value = Number(value)
}

function clearFile() {
  if (isConverting.value) return
  file.value = null
  buffer.value = null
  errorText.value = ''
}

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

async function convert() {
  const input = file.value
  if (!input || isConverting.value) return
  isConverting.value = true
  errorText.value = ''
  try {
    const blob = await convertAudio(input, {
      format: outputFormat.value,
      bitrate: bitrate.value,
      sampleRate: sampleRate.value || undefined,
      numberOfChannels: channels.value || undefined,
    })
    const name = getBaseName(input.name)
    saveAs(blob, `${name}.${AUDIO_FORMAT_META[outputFormat.value].extension}`)
  } catch {
    errorText.value = t('audio.convertError')
  } finally {
    isConverting.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone :disabled="isConverting" @file="load" />

    <section
      v-if="buffer && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.format') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="isConverting"
          @click="clearFile"
        >
          {{ t('audio.clear') }}
        </button>
      </div>

      <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.duration') }}</p>
          <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ info.duration }}
          </p>
        </div>
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.sampleRate') }}</p>
          <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ info.sampleRate }}
          </p>
        </div>
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.channels') }}</p>
          <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ info.channels }}
          </p>
        </div>
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.fileSize') }}</p>
          <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">{{ info.size }}</p>
        </div>
      </div>

      <div class="mt-5 flex flex-wrap items-end gap-4">
        <div class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.outputFormat') }}
          </label>
          <SelectField
            id="audio-format-select"
            :model-value="outputFormat"
            :options="formatOptions"
            :disabled="isConverting"
            @update:model-value="onFormatChange"
          />
        </div>
        <div v-if="isLossyFormat(outputFormat)" class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.bitrate') }}
          </label>
          <SelectField
            :model-value="bitrate"
            :options="bitrateOptions"
            :disabled="isConverting"
            @update:model-value="onBitrateChange"
          />
        </div>
        <div class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.sampleRate') }}
          </label>
          <SelectField
            id="audio-sample-rate"
            :model-value="sampleRate"
            :options="sampleRateOptions"
            :disabled="isConverting || outputFormat === 'ogg'"
            @update:model-value="onSampleRateChange"
          />
          <p v-if="outputFormat === 'ogg'" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.oggSampleRate') }}
          </p>
        </div>
        <div class="w-40">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('audio.channels') }}
          </label>
          <SelectField
            id="audio-channels"
            :model-value="channels"
            :options="channelOptions"
            :disabled="isConverting"
            @update:model-value="onChannelsChange"
          />
        </div>
        <button
          type="button"
          :disabled="isConverting"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="convert"
        >
          {{ isConverting ? t('audio.converting') : t('audio.convert') }}
        </button>
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
