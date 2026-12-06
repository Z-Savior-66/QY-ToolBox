<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, LoaderCircle, Play, Trash2 } from 'lucide-vue-next'
import DocDropZone from '@/components/DocDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getFileExt } from '@/utils/format'
import { DOC_FEATURES } from '@/utils/docFeatures'
import {
  mergeExcel,
  probeExcel,
  splitExcel,
  type ExcelProbe,
  type ExcelResult,
  type ExcelSplitMode,
} from '@/utils/excel'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

interface MergeItem {
  id: string
  file: File
  probe: ExcelProbe
}

const feature = computed(
  () => DOC_FEATURES.find((item) => item.key === props.feature) ?? DOC_FEATURES[0],
)
const title = computed(() => t(feature.value.labelKey))
const isMerge = computed(() => props.feature === 'excelMerge')

const items = ref<MergeItem[]>([])
const file = ref<File | null>(null)
const probe = ref<ExcelProbe | null>(null)
const errorText = ref('')
const isProcessing = ref(false)
const progress = ref(0)
const result = ref<ExcelResult | null>(null)
const resultUrl = ref<string | null>(null)
const resultKind = ref<'xlsx' | 'zip' | 'other'>('other')
let mergeId = 1

const splitMode = ref<ExcelSplitMode>('sheet')
const sheetName = ref('')
const rowsPerFile = ref(1000)
const headerRow = ref(1)

const splitModeOptions = computed(() => [
  { value: 'sheet', label: t('doc.excelSplitBySheet') },
  { value: 'rows', label: t('doc.excelSplitByRows') },
])
const sheetOptions = computed(() =>
  (probe.value?.sheets ?? []).map((sheet) => ({
    value: sheet.name,
    label: `${sheet.name} (${sheet.rows} ${t('doc.rows')})`,
  })),
)

const isExcelFile = (input: File) => {
  const ext = getFileExt(input.name)
  return ext === 'xlsx' || ext === 'xlsm' || /spreadsheet|excel/i.test(input.type)
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  result.value = null
  resultUrl.value = null
  resultKind.value = 'other'
}

function clearFile() {
  file.value = null
  probe.value = null
  sheetName.value = ''
  clearResult()
  errorText.value = ''
}

function clearItems() {
  items.value = []
  clearResult()
}

async function addFiles(files: File[]) {
  errorText.value = ''
  const workbooks = files.filter(isExcelFile)
  if (!workbooks.length) {
    errorText.value = t('doc.unsupportedExcel')
    return
  }
  if (isMerge.value) {
    for (const input of workbooks) {
      try {
        const info = await probeExcel(input)
        items.value.push({ id: `xlsx-${mergeId++}`, file: input, probe: info })
      } catch {
        errorText.value = t('doc.invalidExcel')
      }
    }
    clearResult()
    return
  }

  const input = workbooks[0]
  clearFile()
  file.value = input
  try {
    const info = await probeExcel(input)
    probe.value = info
    sheetName.value = info.sheets[0]?.name ?? ''
    rowsPerFile.value = 1000
    headerRow.value = 1
  } catch {
    errorText.value = t('doc.invalidExcel')
  }
}

function moveItem(index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= items.value.length) return
  const list = items.value
  ;[list[index], list[next]] = [list[next], list[index]]
}

function removeItem(index: number) {
  items.value.splice(index, 1)
  clearResult()
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function onRowsPerFile(e: Event) {
  const value = Math.round(Number((e.target as HTMLInputElement).value))
  if (Number.isFinite(value)) rowsPerFile.value = Math.max(1, value)
}

function onHeaderRow(e: Event) {
  const value = Math.round(Number((e.target as HTMLInputElement).value))
  if (Number.isFinite(value)) headerRow.value = Math.max(1, value)
}

function onSplitModeChange(value: string | number) {
  splitMode.value = value as ExcelSplitMode
}

async function process() {
  if (isProcessing.value) return
  errorText.value = ''
  clearResult()
  if (isMerge.value && items.value.length < 2) {
    errorText.value = t('doc.mergeMin')
    return
  }
  if (!isMerge.value && !file.value) {
    errorText.value = t('doc.noFile')
    return
  }

  isProcessing.value = true
  progress.value = 0
  try {
    let output: ExcelResult
    if (isMerge.value) {
      output = await mergeExcel(
        items.value.map((item) => item.file),
        (value) => (progress.value = value),
      )
    } else if (file.value) {
      output = await splitExcel(
        file.value,
        {
          mode: splitMode.value,
          sheetName: sheetName.value,
          rowsPerFile: rowsPerFile.value,
          headerRow: headerRow.value,
        },
        (value) => (progress.value = value),
      )
    } else {
      throw new Error('unsupported')
    }
    progress.value = 1
    result.value = output
    resultUrl.value = URL.createObjectURL(output.blob)
    resultKind.value = output.blob.type === 'application/zip' ? 'zip' : 'xlsx'
  } catch {
    errorText.value = t('doc.error')
  } finally {
    isProcessing.value = false
  }
}

function download() {
  if (result.value) saveAs(result.value.blob, result.value.fileName)
}

watch(
  () => props.feature,
  () => {
    clearFile()
    clearItems()
    isProcessing.value = false
    progress.value = 0
  },
)

defineExpose({ addFiles })

onBeforeUnmount(clearResult)
</script>

<template>
  <div class="space-y-5">
    <DocDropZone
      kind="excel"
      :multiple="isMerge"
      :disabled="isProcessing"
      @files="addFiles"
    />

    <section
      v-if="isMerge ? items.length > 0 : Boolean(file)"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">{{ title }}</h2>
          <p v-if="isMerge" class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('doc.fileCount', { n: items.length }) }}
          </p>
          <p v-else-if="file && probe" class="text-xs text-gray-500 dark:text-gray-400">
            {{ file.name }} · {{ formatBytes(file.size) }} ·
            {{ t('doc.sheetCount', { n: probe.sheets.length }) }}
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700"
          @click="isMerge ? clearItems() : clearFile()"
        >
          {{ t('doc.clear') }}
        </button>
      </div>

      <div v-if="isMerge" class="space-y-2">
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
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-gray-900 dark:text-gray-100">{{ item.file.name }}</p>
            <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {{ t('doc.sheetCount', { n: item.probe.sheets.length }) }} ·
              {{ formatBytes(item.file.size) }}
            </p>
          </div>
          <div class="flex shrink-0 items-center">
            <button
              type="button"
              :disabled="index === 0 || isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('doc.moveUp')"
              @click="moveItem(index, -1)"
            >
              <ChevronUp :size="14" />
            </button>
            <button
              type="button"
              :disabled="index === items.length - 1 || isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('doc.moveDown')"
              @click="moveItem(index, 1)"
            >
              <ChevronDown :size="14" />
            </button>
            <button
              type="button"
              :disabled="isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('doc.remove')"
              @click="removeItem(index)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>

      <div v-else-if="probe" class="rounded-md border border-gray-200 p-3 dark:border-gray-800">
        <p class="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('doc.worksheets') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <span
            v-for="sheet in probe.sheets"
            :key="sheet.name"
            class="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300"
          >
            {{ sheet.name }} · {{ sheet.rows }} {{ t('doc.rows') }}
          </span>
        </div>
      </div>

      <div v-if="!isMerge" class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('doc.excelSplitMode') }}
          </label>
          <SelectField
            :model-value="splitMode"
            :options="splitModeOptions"
            :disabled="isProcessing"
            @update:model-value="onSplitModeChange"
          />
        </div>
        <template v-if="splitMode === 'rows'">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.excelSheet') }}
            </label>
            <SelectField
              :model-value="sheetName"
              :options="sheetOptions"
              :disabled="isProcessing"
              @update:model-value="sheetName = String($event)"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.rowsPerFile') }}
            </label>
            <input
              :value="rowsPerFile"
              type="number"
              min="1"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
              @input="onRowsPerFile"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.headerRow') }}
            </label>
            <input
              :value="headerRow"
              type="number"
              min="1"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
              @input="onHeaderRow"
            />
          </div>
        </template>
        <div class="sm:col-span-2 lg:col-span-4">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ splitMode === 'sheet' ? t('doc.excelSplitSheetHint') : t('doc.excelSplitRowsHint') }}
          </p>
        </div>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3">
        <div v-if="isProcessing" class="flex min-w-32 flex-1 items-center gap-3">
          <div class="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div
              class="h-full rounded-full bg-indigo-600 transition-[width] dark:bg-indigo-400"
              :style="{ width: `${Math.round(progress * 100)}%` }"
            ></div>
          </div>
          <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {{ Math.round(progress * 100) }}%
          </span>
        </div>
        <button
          type="button"
          :disabled="isProcessing"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ isProcessing ? t('doc.processing') : t('doc.process') }}
        </button>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section
      v-if="result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('doc.result') }}
      </h2>
      <p class="rounded-md bg-gray-50 px-4 py-6 text-center text-sm text-gray-500 dark:bg-gray-800/50 dark:text-gray-400">
        {{ resultKind === 'zip' ? t('doc.zipResultHint') : t('doc.excelResultHint') }}
      </p>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ result.fileName }} · {{ formatBytes(result.blob.size) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-red-50 hover:text-red-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            @click="clearResult"
          >
            <Trash2 :size="14" />
            {{ t('doc.clearResult') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('doc.download') }}
          </button>
        </div>
      </div>
    </section>

    <p v-if="errorText && !file && !items.length" class="text-sm text-red-700 dark:text-red-400">
      {{ errorText }}
    </p>
  </div>
</template>
