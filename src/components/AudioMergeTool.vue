<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, LoaderCircle, Pause, Play, Trash2 } from 'lucide-vue-next'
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
  encodeWav,
  formatAudioTime,
  getAudioContext,
  mergeAudioBuffers,
} from '@/utils/audio'
import {
  AUDIO_FORMAT_META,
  convertAudio,
  isLossyFormat,
  type AudioOutputFormat,
} from '@/utils/audioConvert'
import { formatBytes, genId } from '@/utils/format'

const { t } = useI18n()

interface MergeItem {
  id: string
  file: File
  buffer: AudioBuffer
  duration: number
}

const items = ref<MergeItem[]>([])
const errorText = ref('')
const isExporting = ref(false)
const isPlaying = ref(false)
const format = ref<AudioOutputFormat>('mp3')
const bitrate = ref(192)
/** 试听音量（仅影响试听） */
const volume = ref(20)
/** 相邻音频交叉淡化时长（秒） */
const crossfade = ref(0)
const playProgress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultName = ref('')
let source: AudioBufferSourceNode | null = null
let gainNode: GainNode | null = null
let rafId = 0
let playStartTime = 0
let playStartOffset = 0
let wasPlayingBeforeSeek = false
let mergedCache: AudioBuffer | null = null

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

/** 每个衔接点的实际交叉时长，不超过相邻音频的一半 */
const crossfadeOverlaps = computed(() => {
  if (items.value.length < 2 || crossfade.value <= 0) return []
  return items.value.slice(0, -1).map((item, index) => {
    const next = items.value[index + 1]
    return Math.min(crossfade.value, item.duration / 2, next.duration / 2)
  })
})

const totalDuration = computed(() =>
  Math.max(
    0,
    items.value.reduce((sum, item) => sum + item.duration, 0) -
      crossfadeOverlaps.value.reduce((sum, overlap) => sum + overlap, 0),
  ),
)

function setCrossfade(value: number) {
  if (!Number.isFinite(value)) return
  crossfade.value = Math.max(0, Math.min(3, Math.round(value * 10) / 10))
}

function onCrossfadeInput(e: Event) {
  setCrossfade(Number((e.target as HTMLInputElement).value))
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

/** 列表变化后合并缓存、进度与导出结果失效 */
function invalidate() {
  stop()
  mergedCache = null
  playProgress.value = 0
  resultBlob.value = null
  resultName.value = ''
}

function tick() {
  if (!isPlaying.value) return
  const ctx = getAudioContext()
  const next = playStartOffset + (ctx.currentTime - playStartTime)
  if (next >= totalDuration.value) {
    playProgress.value = 0
    stop()
    return
  }
  playProgress.value = next
  rafId = requestAnimationFrame(tick)
}

async function startPlayback(offset: number) {
  if (!items.value.length) return
  const total = totalDuration.value
  if (total <= 0) return
  const from = Math.max(0, Math.min(offset, total - 0.02))
  if (!mergedCache) {
    mergedCache = mergeAudioBuffers(
      items.value.map((item) => item.buffer),
      crossfade.value,
    )
  }
  stopSource()
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') await ctx.resume()
  const src = ctx.createBufferSource()
  src.buffer = mergedCache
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
  const offset = playProgress.value >= totalDuration.value - 0.05 ? 0 : playProgress.value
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
  playProgress.value = Math.max(0, Math.min(totalDuration.value, value))
  if (isPlaying.value) void startPlayback(playProgress.value)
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

async function addFiles(files: File[]) {
  errorText.value = ''
  invalidate()
  for (const file of files) {
    try {
      const buffer = await decodeAudioFile(file)
      items.value.push({
        id: genId(),
        file,
        buffer: markRaw(buffer),
        duration: buffer.duration,
      })
      mergedCache = null
    } catch {
      errorText.value = t('audio.decodeError')
    }
  }
}

function move(index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= items.value.length) return
  invalidate()
  const list = items.value
  ;[list[index], list[next]] = [list[next], list[index]]
}

function remove(index: number) {
  invalidate()
  items.value.splice(index, 1)
}

function clearAll() {
  invalidate()
  items.value = []
}

watch(volume, (value) => {
  if (gainNode) gainNode.gain.value = value / 100
})

watch(crossfade, invalidate)

function onFormatChange(value: string | number) {
  format.value = value as AudioOutputFormat
  resultBlob.value = null
  resultName.value = ''
}

function onBitrateChange(value: string | number) {
  bitrate.value = Number(value)
  resultBlob.value = null
  resultName.value = ''
}

async function exportMerge() {
  if (items.value.length < 2 || isExporting.value) return
  isExporting.value = true
  stop()
  errorText.value = ''
  resultBlob.value = null
  resultName.value = ''
  try {
    const merged = mergeAudioBuffers(
      items.value.map((item) => item.buffer),
      crossfade.value,
    )
    const wav = encodeWav(merged)
    const blob = await convertAudio(wav, { format: format.value, bitrate: bitrate.value })
    const name = `合并音频.${AUDIO_FORMAT_META[format.value].extension}`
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

onBeforeUnmount(stop)
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone multiple :disabled="isExporting" @files="addFiles" />

    <section
      v-if="items.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('audio.merge') }}
          </h2>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('audio.totalDuration') }}：{{ formatAudioTime(totalDuration) }}
          </p>
        </div>
        <button
          type="button"
          :disabled="isExporting"
          class="clear-btn"
          @click="clearAll"
        >
          {{ t('audio.clear') }}
        </button>
      </div>

      <div class="space-y-2">
        <div
          v-for="(item, index) in items"
          :key="item.id"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <span
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400"
          >
            {{ index + 1 }}
          </span>
          <span class="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-gray-100">
            {{ item.file.name }}
          </span>
          <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {{ formatAudioTime(item.duration) }}
          </span>
          <div class="flex shrink-0 items-center">
            <button
              type="button"
              :disabled="index === 0 || isExporting"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('audio.moveUp')"
              :title="t('audio.moveUp')"
              @click="move(index, -1)"
            >
              <ChevronUp :size="14" />
            </button>
            <button
              type="button"
              :disabled="index === items.length - 1 || isExporting"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('audio.moveDown')"
              :title="t('audio.moveDown')"
              @click="move(index, 1)"
            >
              <ChevronDown :size="14" />
            </button>
            <button
              type="button"
              :disabled="isExporting"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('audio.remove')"
              :title="t('audio.remove')"
              @click="remove(index)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-4">
        <div class="w-56">
          <label
            class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            <span>{{ t('audio.crossfade') }}</span>
            <span class="flex items-center">
              <input
                :value="crossfade"
                type="number"
                min="0"
                max="3"
                step="0.1"
                :disabled="isExporting"
                class="w-12 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onCrossfadeInput"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
            </span>
          </label>
          <input
            :value="crossfade"
            type="range"
            min="0"
            max="3"
            step="0.1"
            :disabled="isExporting"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="onCrossfadeInput"
          />
        </div>
        <p class="max-w-lg flex-1 pb-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ t('audio.crossfadeHint') }}
        </p>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3">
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
          :max="totalDuration"
          step="0.01"
          :disabled="isExporting"
          class="min-w-0 flex-1 accent-indigo-600 disabled:opacity-50"
          :aria-label="t('audio.playbackProgress')"
          @pointerdown="onSeekPointerDown"
          @pointerup="onSeekPointerUp"
          @input="onSeekInput"
        />
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ formatAudioTime(playProgress) }} / {{ formatAudioTime(totalDuration) }}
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

      <div class="mt-4 flex flex-wrap items-end gap-4">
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
          :disabled="items.length < 2 || isExporting"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportMerge"
        >
          <LoaderCircle v-if="isExporting" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{ isExporting ? t('audio.exporting') : t('audio.mergeExport') }}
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
        <HandoffMenu source="audio/merge" :meta="handoffMeta" :build="buildHandoff" />
      </div>
    </section>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
