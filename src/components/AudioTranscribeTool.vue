<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Check, Copy, Download, LoaderCircle, Play } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  useHandoffTarget,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { decodeAudioFile, formatAudioTime } from '@/utils/audio'
import { copyText } from '@/utils/devTools'
import { formatBytes, getBaseName } from '@/utils/format'
import { formatSubtitleTime } from '@/utils/subtitleEditor'
import { transcribeAudio, transcribeState, type TranscribeResult } from '@/utils/transcribe'

const { t } = useI18n()

const file = ref<File | null>(null)
const duration = ref(0)
const reading = ref(false)
const busy = ref(false)
const errorText = ref('')
const language = ref<'auto' | 'zh' | 'en'>('auto')
const timestamps = ref(true)
const result = ref<TranscribeResult | null>(null)
const copied = ref(false)

const languageOptions = computed(() => [
  { value: 'auto', label: t('audio.transcribeAuto') },
  { value: 'zh', label: t('audio.transcribeChinese') },
  { value: 'en', label: t('audio.transcribeEnglish') },
])

const stageText = computed(() => {
  if (transcribeState.status === 'downloading') return t('audio.transcribeDownloading')
  if (transcribeState.status === 'loading') return t('audio.transcribeLoadingModel')
  if (transcribeState.status === 'transcribing') return t('audio.transcribeRecognizing')
  return ''
})

const modelPercent = computed(() => Math.round(transcribeState.fraction * 100))

function clearResult() {
  result.value = null
  copied.value = false
}

function clearFile() {
  if (busy.value) return
  file.value = null
  duration.value = 0
  reading.value = false
  errorText.value = ''
  clearResult()
}

async function addFiles(files: File[] | FileList) {
  const input = Array.from(files)[0]
  if (!input || busy.value) return
  clearFile()
  file.value = input
  reading.value = true
  try {
    const buffer = await decodeAudioFile(input)
    duration.value = buffer.duration
  } catch {
    errorText.value = t('audio.decodeError')
  } finally {
    reading.value = false
  }
}

defineExpose({ addFiles })

useHandoffTarget('audio/transcribe', (payload) => {
  if (payload.files.length) return addFiles(payload.files)
})

async function run() {
  const input = file.value
  if (!input || busy.value) return
  busy.value = true
  errorText.value = ''
  clearResult()
  try {
    const output = await transcribeAudio(input, {
      language: language.value,
      timestamps: timestamps.value,
    })
    result.value = output
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : t('audio.transcribeFailed')
  } finally {
    busy.value = false
  }
}

async function copyResult() {
  if (!result.value?.text) return
  await copyText(result.value.text)
  copied.value = true
  window.setTimeout(() => (copied.value = false), 1600)
}

function downloadTxt() {
  if (!result.value) return
  const base = getBaseName(file.value?.name ?? '音频')
  saveAs(new Blob([result.value.text], { type: 'text/plain;charset=utf-8' }), `${base}-转写.txt`)
}

function downloadSrt() {
  const current = result.value
  if (!current || !current.chunks.length) return
  saveAs(new Blob([srtText.value], { type: 'text/plain;charset=utf-8' }), srtFileName.value)
}

const srtText = computed(() => {
  const current = result.value
  if (!current || !current.chunks.length) return ''
  return current.chunks
    .map((chunk, index) => {
      const end = chunk.end ?? current.chunks[index + 1]?.start ?? current.duration
      const startTime = formatSubtitleTime(chunk.start * 1000, 'srt')
      const endTime = formatSubtitleTime(end * 1000, 'srt')
      return `${index + 1}\n${startTime} --> ${endTime}\n${chunk.text.trim()}\n`
    })
    .join('\n')
})

const srtFileName = computed(() => `${getBaseName(file.value?.name ?? '音频')}-转写.srt`)

const handoffMeta = computed<HandoffMeta | null>(() =>
  timestamps.value && result.value?.chunks.length ? { kind: 'subtitle', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!srtText.value) throw new Error('字幕内容为空')
  return {
    kind: 'subtitle',
    text: srtText.value,
    name: srtFileName.value,
    mime: 'text/plain;charset=utf-8',
  }
}

onBeforeUnmount(() => {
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
          {{ t('audio.duration') }}
          {{ reading ? '—' : formatAudioTime(duration) }}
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
        <label class="block">
          <span class="mb-1.5 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.transcribeLanguage') }}
          </span>
          <SelectField
            :model-value="language"
            :options="languageOptions"
            :disabled="busy"
            @update:model-value="language = $event as 'auto' | 'zh' | 'en'"
          />
        </label>
        <div class="block">
          <span class="mb-1.5 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.transcribeTimestamps') }}
          </span>
          <div class="flex h-[38px] items-center gap-2">
            <ToggleSwitch v-model="timestamps" :disabled="busy" />
            <span class="truncate text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.transcribeTimestampsHint') }}
            </span>
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.transcribeHint') }}
          </p>
          <p v-if="errorText" class="mt-1 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>
        <button
          type="button"
          :disabled="busy || reading"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="run"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('audio.transcribeProcessing') : t('audio.transcribeStart') }}
        </button>
      </div>

      <div
        v-if="busy && stageText"
        class="mt-4 space-y-1.5"
      >
        <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>{{ stageText }}</span>
          <span v-if="transcribeState.status !== 'transcribing'">{{ modelPercent }}%</span>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
            :class="transcribeState.status === 'transcribing' ? 'w-full animate-pulse' : 'transition-[width] duration-200'"
            :style="
              transcribeState.status === 'transcribing'
                ? undefined
                : { width: `${modelPercent}%` }
            "
          ></div>
        </div>
      </div>
    </section>

    <section
      v-if="result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('audio.transcribeResult') }}
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="copyResult"
          >
            <Check v-if="copied" :size="14" class="text-emerald-600 dark:text-emerald-400" />
            <Copy v-else :size="14" />
            {{ copied ? t('dev.copied') : t('dev.copy') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="downloadTxt"
          >
            <Download :size="14" />
            {{ t('audio.transcribeDownloadTxt') }}
          </button>
          <button
            v-if="timestamps && result.chunks.length"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="downloadSrt"
          >
            <Download :size="14" />
            {{ t('audio.transcribeDownloadSrt') }}
          </button>
          <HandoffMenu source="audio/transcribe" :meta="handoffMeta" :build="buildHandoff" />
          <button type="button" class="clear-btn" @click="clearResult">
            {{ t('common.clearResult') }}
          </button>
        </div>
      </div>
      <p v-if="result.text" class="text-sm leading-relaxed whitespace-pre-wrap text-gray-900 dark:text-gray-100">
        {{ result.text }}
      </p>
      <p v-else class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('audio.transcribeEmpty') }}
      </p>
    </section>
  </div>
</template>
