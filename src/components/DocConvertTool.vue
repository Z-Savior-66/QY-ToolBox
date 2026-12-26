<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, LoaderCircle, Play, Trash2 } from 'lucide-vue-next'
import ConvertDropZone from '@/components/ConvertDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  useHandoffTarget,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import {
  CONVERT_ACCEPT,
  CONVERT_FEATURES,
  CONVERT_FEATURE_MAP,
  convertAccepts,
} from '@/utils/convertFeatures'
import { runConvert, type ConvertOptions } from '@/utils/docConvert'
import {
  buildBatchOutput,
  dedupeConvertOutputs,
  ConvertError,
  safeBase,
  type ConvertErrorCode,
  type ConvertOutput,
} from '@/utils/docConvert/common'
import { probeConvertFileMeta, type ConvertFileMeta } from '@/utils/docConvert/meta'
import { formatBytes, getFileExt } from '@/utils/format'
import { selectAllOnFocus } from '@/utils/office/common'
const props = defineProps<{
  feature: string
}>()

const { t } = useI18n()

const feature = computed(() => CONVERT_FEATURE_MAP.get(props.feature) ?? CONVERT_FEATURES[0])
const accept = computed(() => CONVERT_ACCEPT[feature.value.kind])
const reorderable = computed(() => feature.value.merge === true)

const ERROR_KEY: Record<ConvertErrorCode, string> = {
  encrypted: 'convert.error.encrypted',
  'wrong-password': 'convert.error.encrypted',
  'no-text': 'convert.error.noText',
  'legacy-format': 'convert.error.legacy',
  empty: 'convert.error.empty',
  'invalid-file': 'convert.error.invalid',
  'ocr-model': 'convert.error.ocrModel',
  'too-large': 'convert.error.tooLarge',
}

function defaultOptions(): ConvertOptions {
  return {
    range: '',
    dpi: 150,
    imageFormat: 'png',
    pdfVersion: '1.7',
    linearize: false,
    quality: 'standard',
    pdfPageSize: 'a4',
    pageMargin: 18,
    orientation: 'auto',
    headerRows: 1,
    gridlines: true,
    mergeSheets: false,
    excelFormat: 'xlsx',
    wordFormat: 'docx',
    htmlFontSize: 11,
    ocrLanguage: 'chi_sim+eng',
    ocrLayout: 'table',
  }
}

const files = ref<File[]>([])
const fileMetas = reactive(new Map<File, ConvertFileMeta>())
const probing = new Set<File>()
const options = reactive<ConvertOptions>(defaultOptions())
const running = ref(false)
const progress = ref(0)
const result = ref<ConvertOutput | null>(null)
const errorKey = ref('')
let runId = 0

const isPdfImage = computed(() => props.feature === 'pdfToImage')
const isPdfExcel = computed(() => props.feature === 'pdfToExcel')
const isPdfFormat = computed(() => props.feature === 'pdfFormatConvert')
const isExcelPdf = computed(() => props.feature === 'excelToPdf')
const isExcelFormat = computed(() => props.feature === 'excelFormatConvert')
const isWordFormat = computed(() => props.feature === 'wordFormatConvert')
const isHtmlToWord = computed(() => props.feature === 'htmlToWord')
const isImagePdf = computed(() => props.feature === 'imageToPdf')
const isOcr = computed(() => props.feature === 'imageToExcel')
const isScanWord = computed(() => props.feature === 'ocrToWord')
const usesOcrLanguage = computed(() => isOcr.value || isScanWord.value)
const showQuality = computed(() =>
  ['pdfToPpt', 'wordToPdf', 'pptToPdf', 'excelToPdf'].includes(props.feature),
)
const hasOptions = computed(
  () =>
    isPdfImage.value ||
    isPdfExcel.value ||
    isPdfFormat.value ||
    showQuality.value ||
    isExcelPdf.value ||
    isExcelFormat.value ||
    isWordFormat.value ||
    isHtmlToWord.value ||
    isImagePdf.value ||
    isOcr.value ||
    isScanWord.value,
)

const imageFormatOptions = computed(() => [
  { value: 'png', label: t('convert.png') },
  { value: 'jpeg', label: t('convert.jpeg') },
])
const qualityOptions = computed(() => [
  { value: 'standard', label: t('convert.standard') },
  { value: 'high', label: t('convert.high') },
])
const pdfVersionOptions = ['1.4', '1.5', '1.6', '1.7', '2.0'].map((value) => ({
  value,
  label: `PDF ${value}`,
}))
const pageSizeOptions = computed(() => [
  { value: 'a4', label: t('convert.a4') },
  { value: 'letter', label: t('convert.letter') },
])
const imagePageSizeOptions = computed(() => [
  ...pageSizeOptions.value,
  { value: 'auto', label: t('convert.auto') },
])
const orientationOptions = computed(() => [
  { value: 'auto', label: t('convert.autoOrientation') },
  { value: 'portrait', label: t('convert.portrait') },
  { value: 'landscape', label: t('convert.landscape') },
])
const excelFormatOptions = ['xlsx', 'xls', 'ods', 'csv', 'html'].map((value) => ({
  value,
  label: value.toUpperCase(),
}))
const wordFormatOptions = ['docx', 'doc', 'html'].map((value) => ({
  value,
  label: value.toUpperCase(),
}))
const ocrLanguageOptions = computed(() => [
  { value: 'chi_sim+eng', label: t('convert.ocrChineseEnglish') },
  { value: 'chi_sim', label: t('convert.ocrChinese') },
  { value: 'eng', label: t('convert.ocrEnglish') },
])
const ocrLayoutOptions = computed(() => [
  { value: 'table', label: t('convert.ocrTable') },
  { value: 'text', label: t('convert.ocrText') },
])

function setOption<K extends keyof ConvertOptions>(key: K, value: string | number) {
  options[key] = value as ConvertOptions[K]
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function formatMeta(meta: ConvertFileMeta | undefined): string {
  if (!meta) return ''
  switch (meta.type) {
    case 'pages':
      return t('convert.metaPages', { n: meta.count })
    case 'sheets':
      return t('convert.metaSheets', { n: meta.count })
    case 'slides':
      return t('convert.metaSlides', { n: meta.count })
    case 'paragraphs':
      return t('convert.metaParagraphs', { n: meta.count })
    case 'image':
      return `${meta.width} × ${meta.height}`
    case 'items':
      return t('convert.metaItems', { n: meta.count })
    case 'keys':
      return t('convert.metaKeys', { n: meta.count })
    case 'table':
      return t('convert.metaTable', { rows: meta.rows, columns: meta.columns })
  }
}

function fileSummary(file: File): string {
  return [formatMeta(fileMetas.get(file)), formatBytes(file.size)].filter(Boolean).join(' · ')
}

function probeMetas() {
  for (const file of files.value) {
    if (fileMetas.has(file) || probing.has(file)) continue
    probing.add(file)
    probeConvertFileMeta(feature.value.kind, file)
      .then((meta) => {
        if (meta && files.value.includes(file)) fileMetas.set(file, meta)
      })
      .catch(() => {})
      .finally(() => probing.delete(file))
  }
}

function resetOptions() {
  Object.assign(options, defaultOptions())
}

function clearResult() {
  result.value = null
  progress.value = 0
}

function addFiles(input: FileList | File[]) {
  if (running.value) return
  const list = Array.from(input)
  if (!list.length) return
  const accepted = list.filter((file) => convertAccepts(feature.value.kind, file))
  if (!accepted.length) {
    errorKey.value = 'convert.unsupported'
    return
  }
  clearResult()
  errorKey.value = accepted.length < list.length ? 'convert.unsupported' : ''
  files.value = [...files.value, ...accepted]
}

function removeFile(index: number) {
  const [removed] = files.value.splice(index, 1)
  if (removed) fileMetas.delete(removed)
  clearResult()
}

function moveFile(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= files.value.length) return
  const next = [...files.value]
  ;[next[index], next[target]] = [next[target], next[index]]
  files.value = next
  clearResult()
}

function clearFiles() {
  files.value = []
  fileMetas.clear()
  clearResult()
  errorKey.value = ''
}

/** 多文件逐个转换，结果打包为 ZIP；图片转 PDF 则合并为一个输出 */
async function convertSelected(key: string, current: number): Promise<ConvertOutput> {
  const selected = files.value.slice()
  if (feature.value.merge || selected.length === 1) {
    return runConvert(key, selected, { ...options }, (value) => {
      if (current === runId) progress.value = Math.max(0, Math.min(1, value))
    })
  }
  const outputs: ConvertOutput[] = []
  for (let index = 0; index < selected.length; index++) {
    if (current !== runId) throw new ConvertError('invalid-file')
    const output = await runConvert(key, [selected[index]], { ...options }, (value) => {
      if (current === runId) {
        progress.value = (index + Math.max(0, Math.min(1, value))) / selected.length
      }
    })
    if (current !== runId) throw new ConvertError('invalid-file')
    outputs.push(output)
  }
  const zipped = await buildBatchOutput(
    outputs,
    `${safeBase(selected[0].name)}-批量转换.zip`,
    props.feature === 'pdfToImage',
  )
  if (zipped.parts) return zipped
  // 文本类批量结果保留分片，发送时合并为一份文档交给下游编辑器
  return textKindOf(outputs[0]?.fileName ?? '')
    ? { ...zipped, parts: dedupeConvertOutputs(outputs) }
    : zipped
}

async function process() {
  if (running.value) return
  if (!files.value.length) {
    errorKey.value = 'doc.noFile'
    return
  }
  const current = ++runId
  const key = props.feature
  running.value = true
  progress.value = 0
  errorKey.value = ''
  result.value = null
  try {
    const output = await convertSelected(key, current)
    if (current !== runId) return
    result.value = output
    progress.value = 1
  } catch (error) {
    if (current !== runId) return
    const code = error instanceof ConvertError ? error.code : 'invalid-file'
    errorKey.value = ERROR_KEY[code]
  } finally {
    if (current === runId) running.value = false
  }
}

function download() {
  if (result.value) saveAs(result.value.blob, result.value.fileName)
}

const errorText = computed(() => (errorKey.value ? t(errorKey.value) : ''))
const hintKey = computed(() => `convert.hint.${feature.value.key}`)
const hintText = computed(() => `${t(hintKey.value)}${t('common.multipleSuffix')}`)

watch(files, probeMetas, { deep: true })

watch(
  () => props.feature,
  () => {
    runId++
    running.value = false
    files.value = []
    fileMetas.clear()
    clearResult()
    errorKey.value = ''
    resetOptions()
  },
)

defineExpose({ addFiles })

/** 接收图片转 PDF 的图片流转；注册在 feature 监听之后，切换功能时先清空再载入 */
useHandoffTarget(
  () => (props.feature === 'imageToPdf' ? 'convert/imageToPdf' : null),
  (payload) => {
    if (payload.files.length) addFiles(payload.files)
  },
)

const handoffSource = computed(() => `convert/${props.feature}`)

function textKindOf(fileName: string): 'json' | 'markdown' | 'text' | null {
  const ext = getFileExt(fileName).toLowerCase()
  if (ext === 'json') return 'json'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (ext === 'txt' || ext === 'csv') return 'text'
  return null
}

/** 单文件结果按扩展名判断类型；批量文本结果从分片名恢复类型 */
function textKindOfOutput(output: ConvertOutput): 'json' | 'markdown' | 'text' | null {
  for (const name of [output.parts?.[0]?.name, output.fileName]) {
    if (!name) continue
    const kind = textKindOf(name)
    if (kind) return kind
  }
  return null
}

function handoffTextName(output: ConvertOutput, kind: 'json' | 'markdown' | 'text'): string {
  if (!/\.zip$/i.test(output.fileName)) return output.fileName
  const ext = kind === 'markdown' ? 'md' : kind === 'json' ? 'json' : 'txt'
  return `批量转换.${ext}`
}

const handoffMeta = computed<HandoffMeta | null>(() => {
  const current = result.value
  if (!current) return null
  if (props.feature === 'pdfToImage' && current.parts?.length) {
    return { kind: 'image', count: current.parts.length }
  }
  const kind = textKindOfOutput(current)
  return kind ? { kind, count: 1 } : null
})

async function buildHandoff(): Promise<HandoffInit> {
  const current = result.value
  if (!current) throw new Error('没有可发送的结果')
  if (props.feature === 'pdfToImage' && current.parts?.length) {
    return {
      kind: 'image',
      files: current.parts.map(
        (part) => new File([part.blob], part.name, { type: part.blob.type || 'image/png' }),
      ),
    }
  }
  const kind = textKindOfOutput(current) ?? 'text'
  // 批量文本按分片顺序合并，避免只把 ZIP 当作文本发送
  const texts = current.parts?.length
    ? await Promise.all(current.parts.map((part) => part.blob.text()))
    : [await current.blob.text()]
  return { kind, text: texts.join('\n\n'), name: handoffTextName(current, kind) }
}
</script>

<template>
  <div class="space-y-5">
    <ConvertDropZone
      :accept="accept"
      :disabled="running"
      :hint="hintText"
      @files="addFiles"
    />

    <section
      v-if="files.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t(feature.labelKey) }}
          </h2>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('doc.fileCount', { n: files.length }) }}
          </p>
        </div>
        <button
          type="button"
          :disabled="running"
          class="clear-btn"
          @click="clearFiles"
        >
          {{ t('convert.clearFiles') }}
        </button>
      </div>

      <div v-if="files.length" class="space-y-2">
        <div
          v-for="(file, index) in files"
          :key="`${file.name}-${index}`"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <span
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400"
          >
            {{ index + 1 }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-gray-900 dark:text-gray-100">{{ file.name }}</p>
            <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {{ fileSummary(file) }}
            </p>
          </div>
          <div class="flex shrink-0 items-center">
            <template v-if="reorderable">
              <button
                type="button"
                :disabled="index === 0 || running"
                class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('convert.moveUp')"
                @click="moveFile(index, -1)"
              >
                <ChevronUp :size="14" />
              </button>
              <button
                type="button"
                :disabled="index === files.length - 1 || running"
                class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('convert.moveDown')"
                @click="moveFile(index, 1)"
              >
                <ChevronDown :size="14" />
              </button>
            </template>
            <button
              type="button"
              :disabled="running"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('convert.removeFile')"
              @click="removeFile(index)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>

      <p v-if="errorText" class="mt-4 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-5">
        <div v-if="hasOptions" class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <template v-if="isPdfImage">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.pdfImageFormat') }}
            </label>
            <SelectField
              :model-value="options.imageFormat ?? 'png'"
              :options="imageFormatOptions"
              :disabled="running"
              @update:model-value="setOption('imageFormat', $event)"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.dpi') }}
            </label>
            <input
              v-model.number="options.dpi"
              type="number"
              min="72"
              max="600"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.range') }}
            </label>
            <input
              v-model="options.range"
              type="text"
              :placeholder="t('convert.rangeHint')"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ t('convert.rangeHint') }}
            </p>
          </div>
        </template>

        <div v-if="isPdfExcel" class="flex items-center gap-3 sm:col-span-2">
          <ToggleSwitch
            :model-value="options.mergeSheets ?? false"
            :disabled="running"
            @update:model-value="options.mergeSheets = $event"
          />
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('convert.mergeSheets') }}
          </span>
        </div>

        <template v-if="isPdfFormat">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.pdfVersion') }}
            </label>
            <SelectField
              :model-value="options.pdfVersion ?? '1.7'"
              :options="pdfVersionOptions"
              :disabled="running"
              @update:model-value="setOption('pdfVersion', $event)"
            />
          </div>
          <div class="flex items-center gap-3 sm:self-end lg:col-span-2">
            <ToggleSwitch
              :model-value="options.linearize ?? false"
              :disabled="running"
              @update:model-value="options.linearize = $event"
            />
            <span class="whitespace-nowrap text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.linearize') }}
            </span>
          </div>
        </template>

        <div v-if="showQuality">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('convert.quality') }}
          </label>
          <SelectField
            :model-value="options.quality ?? 'standard'"
            :options="qualityOptions"
            :disabled="running"
            @update:model-value="setOption('quality', $event)"
          />
        </div>

        <template v-if="isExcelPdf">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.pageSize') }}
            </label>
            <SelectField
              :model-value="options.pdfPageSize ?? 'a4'"
              :options="pageSizeOptions"
              :disabled="running"
              @update:model-value="setOption('pdfPageSize', $event)"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.orientation') }}
            </label>
            <SelectField
              :model-value="options.orientation ?? 'auto'"
              :options="orientationOptions"
              :disabled="running"
              @update:model-value="setOption('orientation', $event)"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.headerRows') }}
            </label>
            <input
              v-model.number="options.headerRows"
              type="number"
              min="0"
              max="20"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
            />
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ t('convert.headerRowsHint') }}
            </p>
          </div>
          <div class="flex items-center gap-3 sm:self-end">
            <ToggleSwitch
              :model-value="options.gridlines ?? true"
              :disabled="running"
              @update:model-value="options.gridlines = $event"
            />
            <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.gridlines') }}
            </span>
          </div>
        </template>

        <div v-if="isExcelFormat">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('convert.excelFormat') }}
          </label>
          <SelectField
            :model-value="options.excelFormat ?? 'xlsx'"
            :options="excelFormatOptions"
            :disabled="running"
            @update:model-value="setOption('excelFormat', $event)"
          />
        </div>

        <div v-if="isWordFormat">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('convert.wordFormat') }}
          </label>
          <SelectField
            :model-value="options.wordFormat ?? 'docx'"
            :options="wordFormatOptions"
            :disabled="running"
            @update:model-value="setOption('wordFormat', $event)"
          />
        </div>

        <div v-if="isHtmlToWord">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('convert.htmlFontSize') }}
          </label>
          <input
            v-model.number="options.htmlFontSize"
            type="number"
            min="8"
            max="24"
            :disabled="running"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="onNumberFocus"
          />
        </div>

        <template v-if="isImagePdf">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.pageSize') }}
            </label>
            <SelectField
              :model-value="options.pdfPageSize ?? 'a4'"
              :options="imagePageSizeOptions"
              :disabled="running"
              @update:model-value="setOption('pdfPageSize', $event)"
            />
          </div>
          <template v-if="options.pdfPageSize !== 'auto'">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('convert.margin') }}
              </label>
              <input
                v-model.number="options.pageMargin"
                type="number"
                min="0"
                max="96"
                :disabled="running"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="onNumberFocus"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('convert.orientation') }}
              </label>
              <SelectField
                :model-value="options.orientation ?? 'auto'"
                :options="orientationOptions"
                :disabled="running"
                @update:model-value="setOption('orientation', $event)"
              />
            </div>
          </template>
        </template>

        <template v-if="usesOcrLanguage">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.ocrLanguage') }}
            </label>
            <SelectField
              :model-value="options.ocrLanguage ?? 'chi_sim+eng'"
              :options="ocrLanguageOptions"
              :disabled="running"
              @update:model-value="setOption('ocrLanguage', $event)"
            />
          </div>
          <div v-if="isOcr">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('convert.ocrLayout') }}
            </label>
            <SelectField
              :model-value="options.ocrLayout ?? 'table'"
              :options="ocrLayoutOptions"
              :disabled="running"
              @update:model-value="setOption('ocrLayout', $event)"
            />
          </div>
        </template>
        </div>

        <div
          class="flex flex-wrap items-start justify-between gap-3"
          :class="hasOptions ? 'mt-4' : ''"
        >
          <p
            v-if="usesOcrLanguage"
            class="max-w-2xl text-xs leading-5 text-gray-500 dark:text-gray-400"
          >
            {{ isOcr ? t('convert.ocrHint') : t('convert.ocrWordHint') }}
          </p>
          <button
            type="button"
            :disabled="running"
            class="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            @click="process"
          >
            <LoaderCircle v-if="running" :size="14" class="animate-spin" />
            <Play v-else :size="14" />
            {{ running ? t('convert.processing') : t('convert.start') }}
          </button>
        </div>
      </div>

      <div
        v-if="running"
        class="mt-3 flex items-center gap-3"
        role="progressbar"
        :aria-label="t('convert.progress')"
        :aria-valuenow="Math.round(progress * 100)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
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
    </section>

    <p v-if="errorText && !files.length" class="text-sm text-red-700 dark:text-red-400">
      {{ errorText }}
    </p>

    <section
      v-if="result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('convert.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ result.fileName }} · {{ formatBytes(result.blob.size) }}
        </p>
        <div class="flex items-center gap-2">
          <HandoffMenu :source="handoffSource" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('convert.download') }}
          </button>
        </div>
      </div>
      <p
        v-if="result.fileName.toLowerCase().endsWith('.zip')"
        class="mt-2 text-xs text-gray-500 dark:text-gray-400"
      >
        {{ t('doc.zipResultHint') }}
      </p>
    </section>
  </div>
</template>
