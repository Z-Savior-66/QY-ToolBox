<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Check, Copy, Download } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n, type MessageKey } from '@/composables/useI18n'
import {
  useHandoffTarget,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { copyText, downloadBlob, readFileText, selectAllOnFocus } from '@/utils/office/common'
import {
  convertCase,
  countText,
  dedupeText,
  diffLinesSideBySide,
  diffUnified,
  type CaseStyle,
  type DedupeResult,
  type LineDiffResult,
} from '@/utils/office/text'
import type { ChangeObject } from 'diff'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const copiedKey = ref('')
let copyTimer: ReturnType<typeof setTimeout> | null = null
let diffTimer: ReturnType<typeof setTimeout> | null = null

async function copyValue(key: string, value: string) {
  try {
    await copyText(value)
    copiedKey.value = key
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedKey.value = ''
    }, 2000)
  } catch {
    copiedKey.value = ''
  }
}

/* ---------- 文本对比 ---------- */
const oldText = ref('')
const newText = ref('')
const diffMode = ref<'lines' | 'words' | 'chars'>('lines')
const ignoreCase = ref(false)
const ignoreWhitespace = ref(true)
const lineDiff = ref<LineDiffResult | null>(null)
const unifiedDiff = ref<ChangeObject<string>[]>([])
const diffLoading = ref(false)

const diffModeOptions = computed(() => [
  { value: 'lines', label: t('office.diff.modeLines') },
  { value: 'words', label: t('office.diff.modeWords') },
  { value: 'chars', label: t('office.diff.modeChars') },
])

const diffEmpty = computed(() => !oldText.value && !newText.value)
const diffSame = computed(() => {
  if (diffEmpty.value) return false
  if (diffMode.value === 'lines') {
    return !!lineDiff.value && lineDiff.value.added === 0 && lineDiff.value.removed === 0
  }
  return unifiedDiff.value.every((change) => !change.added && !change.removed)
})

async function updateDiff() {
  diffLoading.value = true
  try {
    if (diffMode.value === 'lines') {
      lineDiff.value = await diffLinesSideBySide(oldText.value, newText.value, {
        ignoreCase: ignoreCase.value,
        ignoreWhitespace: ignoreWhitespace.value,
      })
      unifiedDiff.value = []
    } else {
      unifiedDiff.value = await diffUnified(oldText.value, newText.value, diffMode.value, {
        ignoreCase: ignoreCase.value,
        ignoreWhitespace: ignoreWhitespace.value,
      })
      lineDiff.value = null
    }
  } finally {
    diffLoading.value = false
  }
}

function scheduleDiff() {
  if (diffTimer) clearTimeout(diffTimer)
  diffTimer = setTimeout(() => void updateDiff(), 200)
}

watch([oldText, newText, diffMode, ignoreCase, ignoreWhitespace], scheduleDiff)

async function downloadPatch() {
  const { createTwoFilesPatch } = await import('diff')
  const patch = createTwoFilesPatch('original.txt', 'modified.txt', oldText.value, newText.value, '', '', {
    context: 3,
    ignoreWhitespace: ignoreWhitespace.value,
  })
  downloadBlob(new Blob([patch], { type: 'text/plain;charset=utf-8' }), 'changes.patch')
}

/* ---------- 字数统计 ---------- */
const wordText = ref('')
const wordStats = computed(() => countText(wordText.value))
const readingMinutes = computed(() => Math.max(1, Math.ceil(wordStats.value.readingSeconds / 60)))

/* ---------- 大小写转换 ---------- */
const caseInput = ref('')
const caseStyles: { style: CaseStyle; labelKey: MessageKey }[] = [
  { style: 'upper', labelKey: 'office.case.upper' },
  { style: 'lower', labelKey: 'office.case.lower' },
  { style: 'title', labelKey: 'office.case.title' },
  { style: 'sentence', labelKey: 'office.case.sentence' },
  { style: 'camel', labelKey: 'office.case.camel' },
  { style: 'pascal', labelKey: 'office.case.pascal' },
  { style: 'snake', labelKey: 'office.case.snake' },
  { style: 'kebab', labelKey: 'office.case.kebab' },
  { style: 'constant', labelKey: 'office.case.constant' },
  { style: 'alternating', labelKey: 'office.case.alternating' },
]
const caseResults = computed(() =>
  caseInput.value
    ? caseStyles.map((item) => ({ ...item, value: convertCase(caseInput.value, item.style) }))
    : [],
)

/* ---------- 文本去重 ---------- */
const dedupeInput = ref('')
const dedupeOptions = reactive({
  ignoreCase: false,
  trim: true,
  removeEmpty: true,
  sort: 'none' as 'none' | 'asc' | 'length',
})
const dedupeSortOptions = computed(() => [
  { value: 'none', label: t('office.dedupe.sortNone') },
  { value: 'asc', label: t('office.dedupe.sortAsc') },
  { value: 'length', label: t('office.dedupe.sortLength') },
])
const dedupeResult = computed<DedupeResult>(() => dedupeText(dedupeInput.value, dedupeOptions))
const dedupeOutput = computed(() => dedupeResult.value.lines.join('\n'))

function downloadDedupe() {
  if (!dedupeOutput.value) return
  downloadBlob(new Blob([dedupeOutput.value], { type: 'text/plain;charset=utf-8' }), 'deduplicated.txt')
}

const dedupeHandoffMeta = computed<HandoffMeta | null>(() =>
  dedupeOutput.value ? { kind: 'text', count: 1 } : null,
)

function buildDedupeHandoff(): HandoffInit {
  if (!dedupeOutput.value) throw new Error('没有可发送的结果')
  return { kind: 'text', text: dedupeOutput.value, name: 'deduplicated.txt' }
}

async function addFiles(files: File[]) {
  const file = files[0]
  if (!file) return
  const text = await readFileText(file)
  if (props.feature === 'textDiff') {
    if (!oldText.value) oldText.value = text
    else newText.value = text
  } else if (props.feature === 'wordCount') {
    wordText.value = text
  } else if (props.feature === 'caseConvert') {
    caseInput.value = text
  } else if (props.feature === 'textDedupe') {
    dedupeInput.value = text
  }
}

defineExpose({ addFiles })

useHandoffTarget(
  () => (props.feature === 'textDiff' ? 'office/textDiff' : null),
  (payload) => {
    const text = payload.text ?? ''
    if (!text) return
    if (!oldText.value) oldText.value = text
    else newText.value = text
  },
)

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
  if (diffTimer) clearTimeout(diffTimer)
})
</script>

<template>
  <div v-if="feature === 'textDiff'" class="space-y-5">
    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="grid gap-4 lg:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.diff.original') }}
          </span>
          <textarea
            v-model="oldText"
            rows="9"
            :placeholder="t('office.diff.originalPlaceholder')"
            class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.diff.modified') }}
          </span>
          <textarea
            v-model="newText"
            rows="9"
            :placeholder="t('office.diff.modifiedPlaceholder')"
            class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </label>
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-4">
        <label class="block w-36">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.diff.mode') }}
          </span>
          <SelectField v-model="diffMode" :options="diffModeOptions" />
        </label>
        <label class="flex items-center gap-2 pb-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="ignoreCase" />
          {{ t('office.diff.ignoreCase') }}
        </label>
        <label class="flex items-center gap-2 pb-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="ignoreWhitespace" />
          {{ t('office.diff.ignoreWhitespace') }}
        </label>
        <button
          type="button"
          :disabled="diffEmpty"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="downloadPatch"
        >
          <Download :size="14" />
          {{ t('office.diff.downloadPatch') }}
        </button>
      </div>
    </section>

    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <h3 class="font-semibold text-gray-900 dark:text-gray-100">{{ t('office.common.output') }}</h3>
        <span class="rounded-md bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
          {{ t('office.diff.added') }} {{ lineDiff?.added ?? 0 }}
        </span>
        <span class="rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
          {{ t('office.diff.removed') }} {{ lineDiff?.removed ?? 0 }}
        </span>
      </div>

      <p v-if="diffEmpty" class="text-sm text-gray-500 dark:text-gray-400">{{ t('office.diff.empty') }}</p>
      <p v-else-if="diffSame" class="text-sm text-green-700 dark:text-green-400">
        {{ t('office.diff.same') }}
      </p>

      <div
        v-else-if="diffMode === 'lines' && lineDiff"
        class="scrollbar-none max-h-[520px] overflow-auto rounded-md border border-gray-200 font-mono text-xs dark:border-gray-800"
      >
        <div
          v-for="(row, index) in lineDiff.rows"
          :key="index"
          class="grid grid-cols-2 divide-x divide-gray-100 dark:divide-gray-800"
        >
          <div
            class="min-h-[1.5rem] px-2 py-0.5 whitespace-pre-wrap break-all"
            :class="
              row.type === 'changed' && row.left !== null
                ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                : 'text-gray-600 dark:text-gray-400'
            "
          >
            {{ row.left ?? '' }}
          </div>
          <div
            class="min-h-[1.5rem] px-2 py-0.5 whitespace-pre-wrap break-all"
            :class="
              row.type === 'changed' && row.right !== null
                ? 'bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300'
                : 'text-gray-600 dark:text-gray-400'
            "
          >
            {{ row.right ?? '' }}
          </div>
        </div>
      </div>

      <div
        v-else-if="diffMode !== 'lines' && unifiedDiff.length"
        class="scrollbar-none max-h-[520px] overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap dark:border-gray-800 dark:bg-gray-800/40"
      >
        <span
          v-for="(change, index) in unifiedDiff"
          :key="index"
          :class="
            change.added
              ? 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300'
              : change.removed
                ? 'bg-red-100 text-red-800 line-through dark:bg-red-950/60 dark:text-red-300'
                : 'text-gray-600 dark:text-gray-400'
          "
          >{{ change.value }}</span
        >
      </div>
      <p v-if="diffLoading" class="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {{ t('office.common.processing') }}
      </p>
    </section>
  </div>

  <section
    v-else-if="feature === 'wordCount'"
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <textarea
      v-model="wordText"
      rows="12"
      :placeholder="t('office.wordCount.placeholder')"
      class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      @focus="selectAllOnFocus"
    ></textarea>
    <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <div
        v-for="item in [
          { label: t('office.wordCount.chars'), value: wordStats.chars },
          { label: t('office.wordCount.charsNoSpace'), value: wordStats.charsNoSpace },
          { label: t('office.wordCount.cjk'), value: wordStats.cjk },
          { label: t('office.wordCount.words'), value: wordStats.words },
          { label: t('office.wordCount.numbers'), value: wordStats.numbers },
          { label: t('office.wordCount.lines'), value: wordStats.lines },
          { label: t('office.wordCount.paragraphs'), value: wordStats.paragraphs },
          { label: t('office.wordCount.sentences'), value: wordStats.sentences },
        ]"
        :key="item.label"
        class="rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60"
      >
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ item.label }}</p>
        <p class="mt-0.5 text-xl font-semibold text-gray-900 dark:text-gray-100">{{ item.value }}</p>
      </div>
    </div>
    <div class="mt-3 flex justify-end">
      <div class="w-full max-w-[220px] rounded-md bg-indigo-50 px-3 py-2.5 dark:bg-indigo-950/40">
        <p class="text-xs text-indigo-600 dark:text-indigo-300">
          {{ t('office.wordCount.readingTime') }}
        </p>
        <p class="mt-0.5 text-xl font-semibold text-indigo-700 dark:text-indigo-300">
          {{ t('office.wordCount.readingValue', { n: readingMinutes }) }}
        </p>
      </div>
    </div>
  </section>

  <div v-else-if="feature === 'caseConvert'" class="space-y-5">
    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('office.case.input') }}
      </label>
      <textarea
        v-model="caseInput"
        rows="5"
        :placeholder="t('office.case.placeholder')"
        class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      ></textarea>
    </section>

    <p v-if="!caseInput" class="text-sm text-gray-500 dark:text-gray-400">
      {{ t('office.case.empty') }}
    </p>
    <div v-else class="grid gap-3 md:grid-cols-2">
      <div
        v-for="item in caseResults"
        :key="item.style"
        class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="mb-2 flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400">
            {{ t(item.labelKey) }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            @click="copyValue(item.style, item.value)"
          >
            <Check v-if="copiedKey === item.style" :size="12" class="text-green-700 dark:text-green-400" />
            <Copy v-else :size="12" />
            {{ copiedKey === item.style ? t('office.common.copied') : t('office.common.copy') }}
          </button>
        </div>
        <p class="max-h-28 overflow-auto font-mono text-sm break-all whitespace-pre-wrap text-gray-800 dark:text-gray-200">
          {{ item.value }}
        </p>
      </div>
    </div>
  </div>

  <div v-else-if="feature === 'textDedupe'" class="grid gap-5 lg:grid-cols-2">
    <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div>
        <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.dedupe.input') }}
        </label>
        <textarea
          v-model="dedupeInput"
          rows="12"
          :placeholder="t('office.dedupe.placeholder')"
          class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block sm:col-span-2">
          <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
            {{ t('office.dedupe.sort') }}
          </span>
          <SelectField v-model="dedupeOptions.sort" :options="dedupeSortOptions" />
        </label>
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="dedupeOptions.ignoreCase" />
          {{ t('office.dedupe.ignoreCase') }}
        </label>
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="dedupeOptions.trim" />
          {{ t('office.dedupe.trim') }}
        </label>
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="dedupeOptions.removeEmpty" />
          {{ t('office.dedupe.removeEmpty') }}
        </label>
      </div>
    </section>

    <section class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="mb-2 flex items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {{ t('office.dedupe.result') }}
        </h3>
      </div>
      <p v-if="dedupeInput" class="mb-2 text-xs text-gray-500 dark:text-gray-400">
        {{
          t('office.dedupe.stats', {
            total: dedupeResult.total,
            unique: dedupeResult.lines.length,
            removed: dedupeResult.removed,
          })
        }}
      </p>
      <textarea
        :value="dedupeOutput"
        readonly
        rows="10"
        class="scrollbar-none w-full flex-1 resize-y rounded-md border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-sm text-gray-800 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
      ></textarea>
      <div v-if="dedupeResult.duplicates.length" class="mt-3">
        <p class="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">
          {{ t('office.dedupe.duplicates') }}
        </p>
        <ul class="scrollbar-none max-h-28 space-y-1 overflow-auto text-xs text-gray-600 dark:text-gray-400">
          <li v-for="item in dedupeResult.duplicates" :key="item.value" class="flex justify-between gap-3">
            <span class="truncate">{{ item.value }}</span>
            <span class="shrink-0">×{{ item.count }}</span>
          </li>
        </ul>
      </div>
      <p v-if="!dedupeInput" class="mt-2 text-sm text-gray-500 dark:text-gray-400">
        {{ t('office.dedupe.empty') }}
      </p>
      <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
        <HandoffMenu
          source="office/textDedupe"
          :meta="dedupeHandoffMeta"
          :build="buildDedupeHandoff"
        />
        <button
          type="button"
          :disabled="!dedupeOutput"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="downloadDedupe"
        >
          <Download :size="14" />
          {{ t('office.dedupe.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
