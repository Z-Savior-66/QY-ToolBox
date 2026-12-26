<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import {
  ArrowDownUp,
  Check,
  Combine,
  Copy,
  Download,
  Eraser,
  Plus,
  Scissors,
  Subtitles,
  Trash2,
} from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { useI18n } from '@/composables/useI18n'
import {
  useHandoffTarget,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatAudioTime } from '@/utils/audio'
import { getBaseName, getFileExt } from '@/utils/format'
import { selectAllOnFocus } from '@/utils/office/common'
import { decodeSubtitleText } from '@/utils/subtitle'
import {
  cleanSubtitleCues,
  createCue,
  formatSubtitleTime,
  mergeCuePair,
  parseSubtitleEditor,
  parseSubtitleTime,
  replaceInSubtitles,
  scaleSubtitleSpeed,
  serializeSubtitles,
  shiftSubtitles,
  sortCuesByTime,
  splitCueAt,
  type EditableSubtitleCue,
  type SubtitleFormat,
} from '@/utils/subtitleEditor'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const cues = ref<EditableSubtitleCue[]>([])
const sourceName = ref('')
const sourceFormat = ref<SubtitleFormat>('srt')
const errorText = ref('')
const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | null = null

const fileInputRef = ref<HTMLInputElement | null>(null)
const pasteText = ref('')
const exportFormat = ref<SubtitleFormat>('srt')
const offsetValue = ref(500)
const offsetUnit = ref<'ms' | 's'>('ms')
const speedValue = ref(1)
const findText = ref('')
const replaceText = ref('')
const matchCase = ref(false)
const useRegex = ref(false)
const replaceStatus = ref('')
const replaceError = ref(false)

const formatOptions = [
  { value: 'srt', label: 'SRT' },
  { value: 'vtt', label: 'WebVTT' },
  { value: 'ass', label: 'ASS' },
]

const unitOptions = computed<{ value: 'ms' | 's'; label: string }[]>(() => [
  { value: 'ms', label: t('subtitleEditor.unitMs') },
  { value: 's', label: t('subtitleEditor.unitSec') },
])

const durationText = computed(() => {
  const end = cues.value.reduce((max, cue) => Math.max(max, cue.end), 0)
  return formatAudioTime(end / 1000)
})

const exportedText = computed(() => serializeSubtitles(cues.value, exportFormat.value))

function formatLabel(format: SubtitleFormat): string {
  return format === 'vtt' ? 'WebVTT' : format.toUpperCase()
}

function setNotice(text: string) {
  notice.value = text
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

function isSubtitleExt(ext: string): ext is SubtitleFormat {
  return ext === 'srt' || ext === 'vtt' || ext === 'ass'
}

function loadContent(content: string, format: SubtitleFormat | undefined, name: string): boolean {
  try {
    const parsed = parseSubtitleEditor(content, format)
    cues.value = parsed.cues
    sourceFormat.value = parsed.format
    sourceName.value = name
    exportFormat.value = parsed.format
    pasteText.value = ''
    errorText.value = ''
    notice.value = ''
    replaceStatus.value = ''
    replaceError.value = false
    return true
  } catch {
    errorText.value = t('subtitleEditor.invalid')
    return false
  }
}

async function loadFile(file: File) {
  const ext = getFileExt(file.name)
  if (!isSubtitleExt(ext)) {
    errorText.value = t('subtitleEditor.unsupported')
    return
  }
  try {
    const content = decodeSubtitleText(await file.arrayBuffer())
    loadContent(content, ext, file.name)
  } catch {
    errorText.value = t('subtitleEditor.invalid')
  }
}

async function addFiles(files: File[] | FileList) {
  const list = Array.from(files)
  if (!list.length) return
  const subtitle = list.find((file) => isSubtitleExt(getFileExt(file.name)))
  if (!subtitle) {
    errorText.value = t('subtitleEditor.unsupported')
    return
  }
  await loadFile(subtitle)
}

defineExpose({ addFiles })

useHandoffTarget('video/subtitleEditor', async (payload) => {
  if (payload.files.length) {
    await loadFile(payload.files[0])
    return
  }
  const text = payload.text ?? ''
  if (!text.trim()) return
  const ext = getFileExt(payload.name)
  loadContent(
    text,
    isSubtitleExt(ext) ? ext : undefined,
    payload.name || t('subtitleEditor.pastedName'),
  )
})

function onPickFile(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.[0]) void loadFile(input.files[0])
  input.value = ''
}

function onDrop(event: DragEvent) {
  void addFiles(event.dataTransfer?.files ?? [])
}

function importPaste() {
  if (!pasteText.value.trim()) {
    errorText.value = t('subtitleEditor.emptyContent')
    return
  }
  loadContent(pasteText.value, undefined, '')
}

function clearAll() {
  cues.value = []
  sourceName.value = ''
  errorText.value = ''
  notice.value = ''
  replaceStatus.value = ''
  replaceError.value = false
}

function cueRows(text: string): number {
  return Math.min(8, Math.max(1, text.split('\n').length))
}

function commitCueTime(cue: EditableSubtitleCue, field: 'start' | 'end', event: Event) {
  const input = event.target as HTMLInputElement
  const parsed = parseSubtitleTime(input.value)
  const valid =
    Number.isFinite(parsed) &&
    parsed >= 0 &&
    (field === 'start' ? parsed < cue.end : parsed > cue.start)
  if (!valid) {
    input.value = formatSubtitleTime(cue[field], 'vtt')
    errorText.value = t('subtitleEditor.invalidTime')
    return
  }
  errorText.value = ''
  cue[field] = parsed
}

function applyOffset(direction: 1 | -1) {
  const raw = Number(offsetValue.value)
  if (!Number.isFinite(raw) || raw <= 0) return
  const magnitude = Math.round(Math.abs(raw) * (offsetUnit.value === 's' ? 1000 : 1))
  if (!magnitude) return
  errorText.value = ''
  cues.value = shiftSubtitles(cues.value, magnitude * direction)
}

function applySpeed() {
  const raw = Number(speedValue.value)
  if (!Number.isFinite(raw) || raw <= 0) {
    errorText.value = t('subtitleEditor.invalidSpeed')
    return
  }
  errorText.value = ''
  if (raw === 1) return
  cues.value = scaleSubtitleSpeed(cues.value, raw)
}

function cleanAll() {
  const previous = cues.value
  const next = cleanSubtitleCues(previous)
  let changed = 0
  next.forEach((cue, index) => {
    if (cue.text !== previous[index].text) changed += 1
  })
  cues.value = next
  errorText.value = ''
  setNotice(changed ? t('subtitleEditor.cleaned', { n: changed }) : t('subtitleEditor.nothingToClean'))
}

function sortAll() {
  cues.value = sortCuesByTime(cues.value)
  errorText.value = ''
  setNotice(t('subtitleEditor.sorted'))
}

function replaceAll() {
  replaceError.value = false
  if (!findText.value) {
    replaceStatus.value = t('subtitleEditor.replaceEmpty')
    replaceError.value = true
    return
  }
  try {
    const result = replaceInSubtitles(cues.value, findText.value, replaceText.value, {
      matchCase: matchCase.value,
      useRegex: useRegex.value,
    })
    cues.value = result.cues
    replaceStatus.value =
      result.count > 0
        ? t('subtitleEditor.replaced', { n: result.count })
        : t('subtitleEditor.replacedZero')
  } catch {
    replaceStatus.value = t('subtitleEditor.replaceInvalidRegex')
    replaceError.value = true
  }
}

function addCue() {
  const lastEnd = cues.value.reduce((max, cue) => Math.max(max, cue.end), 0)
  const cue = createCue(lastEnd)
  cues.value = [...cues.value, cue]
  void nextTick(() => {
    const textarea = document.getElementById(`cue-text-${cue.id}`) as HTMLTextAreaElement | null
    textarea?.focus()
  })
}

function removeCue(id: string) {
  cues.value = cues.value.filter((cue) => cue.id !== id)
}

function splitCue(id: string) {
  const index = cues.value.findIndex((cue) => cue.id === id)
  if (index === -1) return
  const cue = cues.value[index]
  if (cue.end - cue.start < 2) return
  const [first, second] = splitCueAt(cue)
  cues.value = [...cues.value.slice(0, index), first, second, ...cues.value.slice(index + 1)]
}

function mergeWithNext(index: number) {
  const first = cues.value[index]
  const second = cues.value[index + 1]
  if (!first || !second) return
  const merged = mergeCuePair(first, second)
  cues.value = [...cues.value.slice(0, index), merged, ...cues.value.slice(index + 2)]
}

async function copyExport() {
  await copy('export', exportedText.value)
}

function exportFileName(): string {
  const base = sourceName.value ? getBaseName(sourceName.value) : t('subtitleEditor.defaultFileName')
  return `${base}.${exportFormat.value}`
}

function downloadExport() {
  if (!cues.value.length) return
  const blob = new Blob([exportedText.value], { type: 'text/plain;charset=utf-8' })
  saveAs(blob, exportFileName())
}

/** 烧录工具仅支持 SRT / VTT，ASS 导出格式下不提供流转 */
const handoffMeta = computed<HandoffMeta | null>(() =>
  cues.value.length && exportFormat.value !== 'ass' ? { kind: 'subtitle', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!cues.value.length) throw new Error('字幕内容为空')
  return {
    kind: 'subtitle',
    text: exportedText.value,
    name: exportFileName(),
    mime: 'text/plain;charset=utf-8',
  }
}

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
})
</script>

<template>
  <div class="space-y-5">
    <section
      v-if="!cues.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div
        class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center transition hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600"
        @click="fileInputRef?.click()"
        @dragover.prevent
        @drop.prevent="onDrop"
      >
        <Subtitles :size="36" class="text-gray-500 dark:text-gray-400" />
        <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('subtitleEditor.upload') }}<span class="text-indigo-600 dark:text-indigo-400">{{
            t('dropzone.click')
          }}</span>
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('subtitleEditor.uploadHint') }}
        </p>
        <input
          ref="fileInputRef"
          type="file"
          accept=".srt,.vtt,.ass,text/vtt,application/x-subrip"
          class="hidden"
          @change="onPickFile"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-5">
        <label
          for="subtitle-editor-paste"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('subtitleEditor.pasteLabel') }}
        </label>
        <textarea
          id="subtitle-editor-paste"
          v-model="pasteText"
          rows="7"
          spellcheck="false"
          :placeholder="t('subtitleEditor.pastePlaceholder')"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <div class="mt-3 flex justify-end">
          <button
            type="button"
            :disabled="!pasteText.trim()"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="importPaste"
          >
            {{ t('subtitleEditor.parse') }}
          </button>
        </div>
      </div>
    </section>

    <template v-else>
      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <Subtitles :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
            <p class="max-w-[16rem] truncate text-sm font-medium text-gray-900 dark:text-gray-100">
              {{ sourceName || t('subtitleEditor.pastedName') }}
            </p>
            <span
              class="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              {{ formatLabel(sourceFormat) }}
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('subtitleEditor.cueCount', { n: cues.length }) }} ·
              {{ t('subtitleEditor.duration', { time: durationText }) }}
            </span>
          </div>
          <button type="button" class="clear-btn" @click="clearAll">
            {{ t('subtitleEditor.clear') }}
          </button>
        </div>
        <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      </section>

      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('subtitleEditor.timeline') }}
        </h2>
        <div class="grid gap-5 md:grid-cols-2">
          <div>
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.offset') }}
            </span>
            <div class="flex flex-wrap items-center gap-2">
              <input
                v-model.number="offsetValue"
                type="number"
                min="0"
                step="any"
                :aria-label="t('subtitleEditor.offset')"
                class="w-24 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="selectAllOnFocus"
              />
              <div class="w-28">
                <SegmentedControl v-model="offsetUnit" :options="unitOptions" />
              </div>
              <button
                type="button"
                class="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
                @click="applyOffset(-1)"
              >
                {{ t('subtitleEditor.earlier') }}
              </button>
              <button
                type="button"
                class="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
                @click="applyOffset(1)"
              >
                {{ t('subtitleEditor.later') }}
              </button>
            </div>
            <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              {{ t('subtitleEditor.offsetHint') }}
            </p>
          </div>
          <div>
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.speed') }}
            </span>
            <div class="flex flex-wrap items-center gap-2">
              <input
                v-model.number="speedValue"
                type="number"
                min="0.01"
                step="0.01"
                :aria-label="t('subtitleEditor.speed')"
                class="w-24 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="selectAllOnFocus"
              />
              <span class="text-sm text-gray-500 dark:text-gray-400">×</span>
              <button
                type="button"
                class="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
                @click="applySpeed"
              >
                {{ t('subtitleEditor.speedApply') }}
              </button>
            </div>
            <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              {{ t('subtitleEditor.speedHint') }}
            </p>
          </div>
        </div>
        <div
          class="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 dark:border-gray-800"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
            @click="cleanAll"
          >
            <Eraser :size="14" />
            {{ t('subtitleEditor.clean') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
            @click="sortAll"
          >
            <ArrowDownUp :size="14" />
            {{ t('subtitleEditor.sort') }}
          </button>
          <span v-if="notice" class="text-xs text-gray-500 dark:text-gray-400">{{ notice }}</span>
        </div>
      </section>

      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <h2 class="mb-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('subtitleEditor.findReplace') }}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.find') }}
            </span>
            <input
              v-model="findText"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
              @keydown.enter.prevent="replaceAll"
            />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.replaceWith') }}
            </span>
            <input
              v-model="replaceText"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
              @keydown.enter.prevent="replaceAll"
            />
          </label>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div class="flex items-center gap-2">
            <ToggleSwitch v-model="matchCase" />
            <span class="text-sm text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.matchCase') }}
            </span>
          </div>
          <div class="flex items-center gap-2">
            <ToggleSwitch v-model="useRegex" />
            <span class="text-sm text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.regex') }}
            </span>
          </div>
          <div class="ml-auto flex flex-wrap items-center gap-3">
            <span
              v-if="replaceStatus"
              class="text-xs"
              :class="
                replaceError
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-gray-500 dark:text-gray-400'
              "
            >
              {{ replaceStatus }}
            </span>
            <button
              type="button"
              class="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
              @click="replaceAll"
            >
              {{ t('subtitleEditor.replaceAll') }}
            </button>
          </div>
        </div>
      </section>

      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('subtitleEditor.listHeading') }}
          </h2>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
            @click="addCue"
          >
            <Plus :size="14" />
            {{ t('subtitleEditor.addCue') }}
          </button>
        </div>
        <ol class="space-y-2">
          <li
            v-for="(cue, index) in cues"
            :key="cue.id"
            class="rounded-lg border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40"
          >
            <div class="flex flex-wrap items-center gap-x-2 gap-y-2">
              <span
                class="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-indigo-50 px-1.5 text-xs font-semibold tabular-nums text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                {{ index + 1 }}
              </span>
              <label class="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                <span>{{ t('subtitleEditor.start') }}</span>
                <input
                  :value="formatSubtitleTime(cue.start, 'vtt')"
                  type="text"
                  spellcheck="false"
                  class="w-[7.4rem] rounded-md border border-gray-300 bg-white px-2 py-1 text-xs tabular-nums text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="selectAllOnFocus"
                  @change="commitCueTime(cue, 'start', $event)"
                  @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                />
              </label>
              <label class="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                <span>{{ t('subtitleEditor.end') }}</span>
                <input
                  :value="formatSubtitleTime(cue.end, 'vtt')"
                  type="text"
                  spellcheck="false"
                  class="w-[7.4rem] rounded-md border border-gray-300 bg-white px-2 py-1 text-xs tabular-nums text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="selectAllOnFocus"
                  @change="commitCueTime(cue, 'end', $event)"
                  @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                />
              </label>
              <div class="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  :disabled="cue.end - cue.start < 2"
                  :title="t('subtitleEditor.split')"
                  :aria-label="t('subtitleEditor.split')"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-100"
                  @click="splitCue(cue.id)"
                >
                  <Scissors :size="14" />
                </button>
                <button
                  type="button"
                  :disabled="index === cues.length - 1"
                  :title="t('subtitleEditor.mergeNext')"
                  :aria-label="t('subtitleEditor.mergeNext')"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition hover:border-gray-300 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-100"
                  @click="mergeWithNext(index)"
                >
                  <Combine :size="14" />
                </button>
                <button
                  type="button"
                  :title="t('subtitleEditor.delete')"
                  :aria-label="t('subtitleEditor.delete')"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:border-red-800 dark:hover:text-red-400"
                  @click="removeCue(cue.id)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>
            <textarea
              :id="`cue-text-${cue.id}`"
              v-model="cue.text"
              :rows="cueRows(cue.text)"
              spellcheck="false"
              :placeholder="t('subtitleEditor.cuePlaceholder')"
              :aria-label="t('subtitleEditor.cuePlaceholder')"
              class="mt-2 block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            ></textarea>
          </li>
        </ol>
      </section>

      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('subtitleEditor.export') }}
        </h2>
        <div class="flex flex-wrap items-end gap-4">
          <div class="w-40">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('subtitleEditor.exportFormat') }}
            </span>
            <SelectField
              :model-value="exportFormat"
              :options="formatOptions"
              :aria-label="t('subtitleEditor.exportFormat')"
              @update:model-value="exportFormat = $event as SubtitleFormat"
            />
          </div>
          <div class="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700"
              @click="copyExport"
            >
              <Check v-if="copiedKey === 'export'" :size="14" />
              <Copy v-else :size="14" />
              {{ copiedKey === 'export' ? t('subtitleEditor.copied') : t('subtitleEditor.copy') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              @click="downloadExport"
            >
              <Download :size="14" />
              {{ t('subtitleEditor.download') }}
            </button>
            <HandoffMenu source="video/subtitleEditor" :meta="handoffMeta" :build="buildHandoff" />
          </div>
        </div>
        <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
          {{ t('subtitleEditor.exportHint') }}
        </p>
      </section>
    </template>
  </div>
</template>
