<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import {
  ArrowLeftRight,
  Download,
  FileSearch,
  ImagePlus,
  LoaderCircle,
  Play,
  Trash2,
  X,
} from 'lucide-vue-next'
import DocDropZone from '@/components/DocDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import { probePdf, type PdfProbe } from '@/utils/pdf'
import {
  addPdfPageNumbers,
  checkPdf,
  comparePdfText,
  cropPdfPages,
  fillPdfForm,
  makePdfNup,
  readPdfFormFields,
  repairPdf,
  stampPdfPages,
  type PdfCompareResult,
  type PdfFormFieldState,
  type PdfNupLayout,
  type PdfNupPageSize,
  type PdfPageNumberPosition,
  type PdfStampPosition,
} from '@/utils/pdfExtra'
import { selectAllOnFocus } from '@/utils/office/common'
const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const file = ref<File | null>(null)
const probe = ref<PdfProbe | null>(null)
const busy = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const isPageNumbers = computed(() => props.feature === 'pdfPageNumbers')
const isCrop = computed(() => props.feature === 'pdfCrop')
const isForm = computed(() => props.feature === 'pdfForm')
const isStamp = computed(() => props.feature === 'pdfStamp')
const isCompare = computed(() => props.feature === 'pdfCompare')
const isRepair = computed(() => props.feature === 'pdfRepair')
const isNup = computed(() => props.feature === 'pdfNup')

interface CompareFile {
  file: File
  pages: number
}

const compareFiles = ref<CompareFile[]>([])
const compareResult = ref<PdfCompareResult | null>(null)
const repairChecking = ref(false)
const repairWarnings = ref<string[]>([])
const repairUnreadable = ref(false)
const nupLayout = ref<PdfNupLayout>('2')
const nupPageSize = ref<PdfNupPageSize>('a4')
const nupMargin = ref(10)
const nupGap = ref(5)

const numberPosition = ref<PdfPageNumberPosition>('bottom-center')
const startNumber = ref(1)
const fontSize = ref(12)
const numberMargin = ref(10)

const cropMargins = ref({ top: 10, right: 10, bottom: 10, left: 10 })

const formFields = ref<PdfFormFieldState[]>([])
const formLoading = ref(false)
const flatten = ref(false)
let formToken = 0

const stampFile = ref<File | null>(null)
const stampUrl = ref<string | null>(null)
const stampInputRef = ref<HTMLInputElement | null>(null)
const stampPosition = ref<PdfStampPosition>('bottom-right')
const stampWidth = ref(25)
const stampOpacity = ref(0.9)
const stampMargin = ref(10)

const positionOptions = computed(() => [
  { value: 'top-left', label: t('pdfExtra.pos.topLeft') },
  { value: 'top-center', label: t('pdfExtra.pos.topCenter') },
  { value: 'top-right', label: t('pdfExtra.pos.topRight') },
  { value: 'middle-left', label: t('pdfExtra.pos.middleLeft') },
  { value: 'middle-center', label: t('pdfExtra.pos.middleCenter') },
  { value: 'middle-right', label: t('pdfExtra.pos.middleRight') },
  { value: 'bottom-left', label: t('pdfExtra.pos.bottomLeft') },
  { value: 'bottom-center', label: t('pdfExtra.pos.bottomCenter') },
  { value: 'bottom-right', label: t('pdfExtra.pos.bottomRight') },
])

const numberPositionOptions = computed(() =>
  positionOptions.value.filter((option) => !option.value.startsWith('middle')),
)

const nupLayoutOptions = computed(() =>
  (['2', '4', '6', '9'] as PdfNupLayout[]).map((value) => ({
    value,
    label: t('pdfExtra.nupCount', { n: value }),
  })),
)

const nupPageSizeOptions = computed(() => [
  { value: 'a4' as const, label: 'A4' },
  { value: 'letter' as const, label: 'Letter' },
  { value: 'source' as const, label: t('pdfExtra.nupSource') },
])

const encrypted = computed(() => Boolean(probe.value?.encrypted))

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
  compareResult.value = null
}

function clearFile() {
  if (busy.value) return
  file.value = null
  probe.value = null
  compareFiles.value = []
  repairWarnings.value = []
  repairUnreadable.value = false
  repairChecking.value = false
  formFields.value = []
  formLoading.value = false
  formToken++
  errorText.value = ''
  clearResult()
}

function reset() {
  clearFile()
  startNumber.value = 1
  fontSize.value = 12
  numberMargin.value = 10
  numberPosition.value = 'bottom-center'
  cropMargins.value = { top: 10, right: 10, bottom: 10, left: 10 }
  flatten.value = false
  stampPosition.value = 'bottom-right'
  stampWidth.value = 25
  stampOpacity.value = 0.9
  stampMargin.value = 10
  nupLayout.value = '2'
  nupPageSize.value = 'a4'
  nupMargin.value = 10
  nupGap.value = 5
  clearStamp()
}

watch(
  () => props.feature,
  () => {
    if (!busy.value) reset()
  },
)

const isPdf = (input: File) =>
  /pdf/i.test(input.type) || getFileExt(input.name).toLowerCase() === 'pdf'

async function addFiles(files: File[] | FileList) {
  const list = Array.from(files)
  if (!list.length || busy.value) return

  if (isCompare.value) {
    const remaining = 2 - compareFiles.value.length
    if (remaining <= 0) return
    const pdfs = list.filter(isPdf).slice(0, remaining)
    if (!pdfs.length) {
      errorText.value = t('doc.unsupportedPdf')
      return
    }
    errorText.value = ''
    clearResult()
    for (const input of pdfs) {
      try {
        const info = await probePdf(input)
        if (info.encrypted) {
          errorText.value = t('pdfOcr.encrypted')
          continue
        }
        compareFiles.value.push({ file: input, pages: info.pages })
      } catch {
        errorText.value = t('pdfOcr.invalid')
      }
    }
    if (compareFiles.value.length === 2) errorText.value = ''
    return
  }

  const input = list[0]
  if (!isPdf(input)) {
    errorText.value = t('doc.unsupportedPdf')
    return
  }
  clearFile()

  if (isRepair.value) {
    file.value = input
    try {
      probe.value = await probePdf(input)
    } catch {
      // 结构损坏的 PDF 仍可通过重写修复
      probe.value = null
    }
    if (probe.value?.encrypted) errorText.value = t('pdfOcr.encrypted')
    else void runRepairCheck(input)
    return
  }

  try {
    const info = await probePdf(input)
    file.value = input
    probe.value = info
    if (info.encrypted) {
      errorText.value = t('pdfOcr.encrypted')
      return
    }
    if (isForm.value) await loadFormFields(input)
  } catch {
    file.value = null
    probe.value = null
    errorText.value = t('pdfOcr.invalid')
  }
}

defineExpose({ addFiles })

async function runRepairCheck(input: File) {
  repairChecking.value = true
  repairWarnings.value = []
  repairUnreadable.value = false
  try {
    const result = await checkPdf(input)
    if (file.value !== input) return
    repairWarnings.value = result.warnings
    repairUnreadable.value = !result.readable
  } finally {
    if (file.value === input) repairChecking.value = false
  }
}

function removeCompareFile(index: number) {
  if (busy.value) return
  compareFiles.value.splice(index, 1)
  clearResult()
  errorText.value = ''
}

function swapCompareFiles() {
  if (busy.value || compareFiles.value.length !== 2) return
  compareFiles.value.reverse()
  clearResult()
}

async function loadFormFields(input: File) {
  const token = ++formToken
  formLoading.value = true
  try {
    const fields = await readPdfFormFields(input)
    if (token !== formToken) return
    formFields.value = fields
  } catch {
    if (token === formToken) formFields.value = []
  } finally {
    if (token === formToken) formLoading.value = false
  }
}

function setFieldValue(field: PdfFormFieldState, event: Event) {
  field.value = (event.target as HTMLInputElement | HTMLSelectElement).value
}

function openStampPicker() {
  if (!busy.value) stampInputRef.value?.click()
}

function onStampPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  if (!picked) return
  if (!/^image\/(png|jpe?g)$/i.test(picked.type) && !/\.(png|jpe?g)$/i.test(picked.name)) {
    errorText.value = t('pdfExtra.stampUnsupported')
    return
  }
  clearStamp()
  stampFile.value = picked
  stampUrl.value = URL.createObjectURL(picked)
  errorText.value = ''
}

function clearStamp() {
  if (stampUrl.value) URL.revokeObjectURL(stampUrl.value)
  stampUrl.value = null
  stampFile.value = null
}

const canProcess = computed(() => {
  if (busy.value) return false
  if (isCompare.value) return compareFiles.value.length === 2
  if (!file.value || encrypted.value) return false
  if (isForm.value) return !formLoading.value && formFields.value.length > 0
  if (isStamp.value) return Boolean(stampFile.value)
  return true
})

const nameSuffix = computed(() => {
  if (isPageNumbers.value) return t('pdfExtra.namePageNumbers')
  if (isCrop.value) return t('pdfExtra.nameCrop')
  if (isForm.value) return t('pdfExtra.nameForm')
  if (isRepair.value) return t('pdfExtra.nameRepair')
  if (isNup.value) return t('pdfExtra.nameNup')
  return t('pdfExtra.nameStamp')
})

const visibleDiffs = computed(() => compareResult.value?.diffs.slice(0, 50) ?? [])

async function process() {
  if (!canProcess.value) return

  if (isCompare.value) {
    const [left, right] = compareFiles.value
    busy.value = true
    errorText.value = ''
    clearResult()
    try {
      compareResult.value = await comparePdfText(left.file, right.file)
    } catch {
      errorText.value = t('pdfExtra.failed')
    } finally {
      busy.value = false
    }
    return
  }

  const input = file.value
  if (!input) return
  if (isCrop.value) {
    const margins = cropMargins.value
    if (!margins.top && !margins.right && !margins.bottom && !margins.left) {
      errorText.value = t('pdfExtra.cropEmpty')
      return
    }
  }
  busy.value = true
  errorText.value = ''
  clearResult()
  try {
    let blob: Blob
    if (isPageNumbers.value) {
      blob = await addPdfPageNumbers(input, {
        position: numberPosition.value,
        start: startNumber.value,
        fontSize: fontSize.value,
        margin: numberMargin.value,
      })
    } else if (isCrop.value) {
      blob = await cropPdfPages(input, cropMargins.value)
    } else if (isForm.value) {
      blob = await fillPdfForm(input, formFields.value, flatten.value)
    } else if (isRepair.value) {
      blob = await repairPdf(input)
    } else if (isNup.value) {
      blob = await makePdfNup(input, {
        layout: nupLayout.value,
        pageSize: nupPageSize.value,
        margin: nupMargin.value,
        gap: nupGap.value,
      })
    } else {
      blob = await stampPdfPages(input, stampFile.value!, {
        position: stampPosition.value,
        widthPercent: stampWidth.value,
        opacity: stampOpacity.value,
        margin: stampMargin.value,
      })
    }
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-${nameSuffix.value}.pdf`
    resultSize.value = blob.size
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'CROP_TOO_LARGE') errorText.value = t('pdfExtra.cropTooLarge')
    else if (message === 'UNSUPPORTED_STAMP') errorText.value = t('pdfExtra.stampUnsupported')
    else errorText.value = t('pdfExtra.failed')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  clearStamp()
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
})
</script>

<template>
  <div class="space-y-5">
    <DocDropZone
      v-if="isCompare ? compareFiles.length < 2 : !file"
      kind="pdf"
      :multiple="isCompare"
      :disabled="busy"
      @files="addFiles"
    />

    <section
      v-if="isCompare && compareFiles.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <FileSearch :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ t('pdfExtra.compareTitle') }}
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('doc.clear') }}
        </button>
      </div>

      <ul class="space-y-2">
        <li
          v-for="(item, index) in compareFiles"
          :key="`${item.file.name}-${index}`"
          class="flex items-center gap-3 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <span
            class="shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300"
          >
            {{ index === 0 ? t('pdfExtra.compareLeft') : t('pdfExtra.compareRight') }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
              {{ item.file.name }}
            </p>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ formatBytes(item.file.size) }} ·
              {{ t('doc.pageCount', { n: item.pages }) }}
            </p>
          </div>
          <button
            type="button"
            class="rounded p-1 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            :disabled="busy"
            :aria-label="t('office.common.remove')"
            @click="removeCompareFile(index)"
          >
            <Trash2 :size="14" />
          </button>
        </li>
      </ul>

      <div class="mt-3 flex flex-wrap items-end justify-between gap-2">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('pdfExtra.compareHint') }}</p>
          <p v-if="errorText" class="mt-1 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="compareFiles.length === 2"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-700"
            :disabled="busy"
            @click="swapCompareFiles"
          >
            <ArrowLeftRight :size="13" />
            {{ t('pdfExtra.compareSwap') }}
          </button>
          <button
            type="button"
            :disabled="!canProcess"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="process"
          >
            <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
            <Play v-else :size="14" />
            {{ busy ? t('pdfExtra.comparing') : t('pdfExtra.compareStart') }}
          </button>
        </div>
      </div>
    </section>

    <section
      v-if="file && !isCompare"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <FileSearch :size="18" class="shrink-0 text-indigo-500 dark:text-indigo-400" />
          <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ file.name }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ formatBytes(file.size) }}
            <template v-if="probe && !probe.encrypted">
              · {{ t('doc.pageCount', { n: probe.pages }) }}
            </template>
          </p>
        </div>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('doc.clear') }}
        </button>
      </div>

      <div v-if="isPageNumbers" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="block sm:col-span-2">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.pagePosition') }}
          </span>
          <SelectField
            :model-value="numberPosition"
            :options="numberPositionOptions"
            :disabled="busy"
            @update:model-value="numberPosition = $event as PdfPageNumberPosition"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.start') }}
          </span>
          <input
            v-model.number="startNumber"
            type="number"
            min="0"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.fontSize') }}
          </span>
          <input
            v-model.number="fontSize"
            type="number"
            min="6"
            max="48"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.marginMm') }}
          </span>
          <input
            v-model.number="numberMargin"
            type="number"
            min="0"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
      </div>

      <div v-else-if="isCrop" class="space-y-3">
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label
            v-for="side in (['top', 'right', 'bottom', 'left'] as const)"
            :key="side"
            class="block"
          >
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t(`pdfExtra.side.${side}`) }}
            </span>
            <input
              v-model.number="cropMargins[side]"
              type="number"
              min="0"
              :disabled="busy"
              @focus="($event.target as HTMLInputElement).select()"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />
          </label>
        </div>
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('pdfExtra.cropHint') }}</p>
      </div>

      <div v-else-if="isForm" class="space-y-3">
        <p v-if="formLoading" class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          <LoaderCircle :size="14" class="animate-spin" />
          {{ t('pdfExtra.formLoading') }}
        </p>
        <p
          v-else-if="!formFields.length"
          class="text-sm text-gray-500 dark:text-gray-400"
        >
          {{ t('pdfExtra.formEmpty') }}
        </p>
        <ul v-else class="space-y-3">
          <li v-for="field in formFields" :key="field.name" class="block">
            <template v-if="field.type === 'checkbox'">
              <label class="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="Boolean(field.value)"
                  :disabled="busy"
                  @update:model-value="field.value = $event"
                />
                <span class="truncate">{{ field.name }}</span>
              </label>
            </template>
            <template v-else-if="field.type === 'text'">
              <span class="mb-1 block truncate text-xs text-gray-500 dark:text-gray-400">
                {{ field.name }}
              </span>
              <input
                :value="String(field.value)"
                type="text"
                :disabled="busy"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @input="setFieldValue(field, $event)"
                @focus="selectAllOnFocus"
              />
            </template>
            <template v-else>
              <span class="mb-1 block truncate text-xs text-gray-500 dark:text-gray-400">
                {{ field.name }}
              </span>
              <select
                :value="String(field.value)"
                :disabled="busy"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @change="setFieldValue(field, $event)"
              >
                <option value=""></option>
                <option v-for="option in field.options" :key="option" :value="option">
                  {{ option }}
                </option>
              </select>
            </template>
          </li>
        </ul>
        <label class="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
          <ToggleSwitch v-model="flatten" :disabled="busy" />
          {{ t('pdfExtra.flatten') }}
        </label>
      </div>

      <div v-else-if="isStamp" class="space-y-4">
        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            :disabled="busy"
            @click="openStampPicker"
          >
            <ImagePlus :size="16" />
            {{ t('pdfExtra.stampSelect') }}
          </button>
          <input
            ref="stampInputRef"
            type="file"
            accept="image/png,image/jpeg"
            class="hidden"
            @change="onStampPicked"
          />
          <div v-if="stampUrl" class="relative">
            <img
              :src="stampUrl"
              alt=""
              class="h-14 w-14 rounded-md border border-gray-200 bg-[linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%),linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%)] bg-[length:12px_12px] bg-[position:0_0,6px_6px] object-contain p-1 dark:border-gray-700"
            />
            <button
              type="button"
              class="absolute -top-1.5 -right-1.5 rounded-full bg-gray-700 p-0.5 text-white hover:bg-gray-900 disabled:opacity-50"
              :disabled="busy"
              :aria-label="t('pdfExtra.stampClear')"
              :title="t('pdfExtra.stampClear')"
              @click="clearStamp"
            >
              <X :size="12" />
            </button>
          </div>
        </div>
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('pdfExtra.stampHint') }}</p>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label class="block sm:col-span-2">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('pdfExtra.pagePosition') }}
            </span>
            <SelectField
              :model-value="stampPosition"
              :options="positionOptions"
              :disabled="busy"
              @update:model-value="stampPosition = $event as PdfStampPosition"
            />
          </label>
          <label class="block">
            <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('pdfExtra.stampWidth') }}
              <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                {{ stampWidth }}%
              </span>
            </span>
            <span class="flex h-[38px] items-center">
              <input
                v-model.number="stampWidth"
                type="range"
                min="5"
                max="80"
                :disabled="busy"
                class="w-full accent-indigo-600"
              />
            </span>
          </label>
          <label class="block">
            <span class="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('pdfExtra.stampOpacity') }}
              <span class="text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">
                {{ Math.round(stampOpacity * 100) }}%
              </span>
            </span>
            <span class="flex h-[38px] items-center">
              <input
                v-model.number="stampOpacity"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                :disabled="busy"
                class="w-full accent-indigo-600"
              />
            </span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('pdfExtra.marginMm') }}
            </span>
            <input
              v-model.number="stampMargin"
              type="number"
              min="0"
              :disabled="busy"
              @focus="($event.target as HTMLInputElement).select()"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />
          </label>
        </div>
      </div>

      <div v-else-if="isRepair" class="space-y-3">
        <p
          v-if="repairChecking"
          class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"
        >
          <LoaderCircle :size="14" class="animate-spin" />
          {{ t('pdfExtra.repairChecking') }}
        </p>
        <p v-else-if="repairUnreadable" class="text-sm text-amber-700 dark:text-amber-400">
          {{ t('pdfExtra.repairUnreadable') }}
        </p>
        <template v-else-if="repairWarnings.length">
          <p class="text-sm text-amber-700 dark:text-amber-400">
            {{ t('pdfExtra.repairWarnings', { n: repairWarnings.length }) }}
          </p>
          <ul
            class="scrollbar-none max-h-32 space-y-1 overflow-auto rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
          >
            <li
              v-for="(warning, index) in repairWarnings.slice(0, 20)"
              :key="index"
              class="break-all"
            >
              {{ warning }}
            </li>
          </ul>
        </template>
        <p v-else class="text-sm text-emerald-700 dark:text-emerald-400">
          {{ t('pdfExtra.repairNoIssues') }}
        </p>
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('pdfExtra.repairHint') }}</p>
      </div>

      <div v-else-if="isNup" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.nupLayout') }}
          </span>
          <SelectField
            :model-value="nupLayout"
            :options="nupLayoutOptions"
            :disabled="busy"
            @update:model-value="nupLayout = $event as PdfNupLayout"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.nupPageSize') }}
          </span>
          <SelectField
            :model-value="nupPageSize"
            :options="nupPageSizeOptions"
            :disabled="busy"
            @update:model-value="nupPageSize = $event as PdfNupPageSize"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.marginMm') }}
          </span>
          <input
            v-model.number="nupMargin"
            type="number"
            min="0"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfExtra.nupGap') }}
          </span>
          <input
            v-model.number="nupGap"
            type="number"
            min="0"
            :disabled="busy"
            @focus="($event.target as HTMLInputElement).select()"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        <div class="flex flex-wrap items-end gap-3 sm:col-span-2 lg:col-span-4">
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('pdfExtra.nupHint') }}
            </p>
            <p v-if="errorText" class="mt-1 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
          </div>
          <button
            type="button"
            :disabled="!canProcess"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="process"
          >
            <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
            <Play v-else :size="14" />
            {{ busy ? t('pdfExtra.processing') : t('pdfExtra.process') }}
          </button>
        </div>
      </div>
    </section>

    <section
      v-if="compareResult && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('pdfExtra.compareResult') }}
        </h2>
        <div class="flex flex-wrap items-center gap-3">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{
              t('pdfExtra.comparePages', {
                left: compareResult.leftPages,
                right: compareResult.rightPages,
              })
            }}
          </p>
          <button type="button" class="clear-btn" @click="clearResult">
            {{ t('common.clearResult') }}
          </button>
        </div>
      </div>

      <p v-if="compareResult.emptyText" class="mt-3 text-sm text-amber-700 dark:text-amber-400">
        {{ t('pdfExtra.compareEmptyText') }}
      </p>
      <p
        v-else-if="compareResult.identical"
        class="mt-3 text-sm text-emerald-700 dark:text-emerald-400"
      >
        {{ t('pdfExtra.compareIdentical') }}
      </p>
      <template v-else>
        <p class="mt-2 text-sm text-gray-600 dark:text-gray-300">
          {{ t('pdfExtra.compareDiffSummary', { n: compareResult.diffs.length }) }}
        </p>
        <p v-if="compareResult.truncated" class="mt-1 text-xs text-amber-700 dark:text-amber-400">
          {{ t('pdfExtra.compareTruncated') }}
        </p>
        <div class="scrollbar-none mt-4 max-h-[560px] space-y-3 overflow-auto pr-1">
          <article
            v-for="diff in visibleDiffs"
            :key="diff.page"
            class="rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
          >
            <p class="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
              <span>{{ t('pdfExtra.comparePage', { n: diff.page }) }}</span>
              <span v-if="diff.missingRight" class="text-red-600 dark:text-red-400">
                {{ t('pdfExtra.compareOnlyLeft') }}
              </span>
              <span v-if="diff.missingLeft" class="text-emerald-600 dark:text-emerald-400">
                {{ t('pdfExtra.compareOnlyRight') }}
              </span>
            </p>
            <p class="text-sm leading-6 break-words whitespace-pre-wrap text-gray-800 dark:text-gray-200">
              <span
                v-for="(part, index) in diff.parts"
                :key="index"
                :class="
                  part.added
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                    : part.removed
                      ? 'bg-red-100 text-red-900 line-through decoration-red-400 dark:bg-red-950 dark:text-red-200'
                      : undefined
                "
                >{{ part.value }}</span
              >
            </p>
          </article>
          <p
            v-if="compareResult.diffs.length > visibleDiffs.length"
            class="text-xs text-gray-500 dark:text-gray-400"
          >
            {{ t('pdfExtra.compareMore', { n: compareResult.diffs.length - visibleDiffs.length }) }}
          </p>
        </div>
      </template>
    </section>

    <section
      v-if="resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('pdfExtra.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultSize) }}
      </p>
      <div class="mt-4 flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('pdfExtra.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
