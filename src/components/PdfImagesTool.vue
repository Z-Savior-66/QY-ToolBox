<script setup lang="ts">
import { computed, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, FileSearch, Images, LoaderCircle, Play } from 'lucide-vue-next'
import DocDropZone from '@/components/DocDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getFileExt } from '@/utils/format'
import { probePdf, type PdfProbe } from '@/utils/pdf'
import { extractPdfImages, type PdfImagesResult } from '@/utils/docConvert/pdfImages'
import { ConvertError } from '@/utils/docConvert/common'

const { t } = useI18n()

const file = ref<File | null>(null)
const probe = ref<PdfProbe | null>(null)
const minSide = ref('64')
const busy = ref(false)
const progress = ref(0)
const result = ref<PdfImagesResult | null>(null)
const errorText = ref('')

const minSideOptions = computed(() => [
  { value: '0', label: t('pdfImages.allSizes') },
  { value: '32', label: t('pdfImages.minSide', { n: 32 }) },
  { value: '64', label: t('pdfImages.minSide', { n: 64 }) },
  { value: '128', label: t('pdfImages.minSide', { n: 128 }) },
  { value: '256', label: t('pdfImages.minSide', { n: 256 }) },
])

const encrypted = computed(() => Boolean(probe.value?.encrypted))
const canProcess = computed(() => Boolean(file.value) && !encrypted.value && !busy.value)

function isPdf(input: File): boolean {
  return /pdf/i.test(input.type) || getFileExt(input.name).toLowerCase() === 'pdf'
}

function clearFile() {
  if (busy.value) return
  file.value = null
  probe.value = null
  result.value = null
  errorText.value = ''
  progress.value = 0
}

async function addFiles(files: File[] | FileList) {
  if (busy.value) return
  const input = Array.from(files)[0]
  if (!input) return
  if (!isPdf(input)) {
    errorText.value = t('doc.unsupportedPdf')
    return
  }
  clearFile()
  try {
    const info = await probePdf(input)
    file.value = input
    probe.value = info
    if (info.encrypted) errorText.value = t('pdfOcr.encrypted')
  } catch {
    errorText.value = t('pdfOcr.invalid')
  }
}

defineExpose({ addFiles })

async function process() {
  const input = file.value
  if (!input || !canProcess.value) return
  busy.value = true
  progress.value = 0
  result.value = null
  errorText.value = ''
  try {
    result.value = await extractPdfImages(
      input,
      { minSide: Number(minSide.value) },
      (value) => {
        progress.value = Math.max(0, Math.min(1, value))
      },
    )
    progress.value = 1
  } catch (error) {
    const code = error instanceof ConvertError ? error.code : ''
    if (code === 'encrypted') errorText.value = t('pdfOcr.encrypted')
    else if (code === 'no-text') errorText.value = t('pdfImages.empty')
    else errorText.value = t('pdfOcr.invalid')
  } finally {
    busy.value = false
  }
}

function download() {
  if (result.value) saveAs(result.value.blob, result.value.fileName)
}

const handoffMeta = computed<HandoffMeta | null>(() =>
  result.value?.parts?.length ? { kind: 'image', count: result.value.parts.length } : null,
)

const buildHandoff = createBlobHandoffBuilder(
  'image',
  () => result.value?.parts?.map((part) => ({ blob: part.blob, name: part.name })) ?? [],
  { emptyMessage: '没有可发送的图片' },
)
</script>

<template>
  <div class="space-y-5">
    <DocDropZone v-if="!file" kind="pdf" :disabled="busy" @files="addFiles" />

    <section
      v-if="file"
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
        <button type="button" class="clear-btn" :disabled="busy" @click="clearFile">
          {{ t('doc.clear') }}
        </button>
      </div>

      <div class="flex flex-wrap items-end gap-4">
        <label class="block w-full max-w-[220px]">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfImages.minSize') }}
          </span>
          <SelectField v-model="minSide" :options="minSideOptions" :disabled="busy" />
        </label>
      </div>

      <div v-if="busy" class="mt-4 flex items-center gap-3">
        <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-600 transition-[width] duration-200"
            :style="{ width: `${Math.round(progress * 100)}%` }"
          ></div>
        </div>
        <span class="w-10 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ Math.round(progress * 100) }}%
        </span>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      <p v-else class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('pdfImages.hint') }}</p>

      <div class="mt-4 flex justify-end">
        <button
          type="button"
          :disabled="!canProcess"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('pdfImages.processing') : t('pdfImages.start') }}
        </button>
      </div>
    </section>

    <section
      v-if="result && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Images :size="17" />
          {{ t('pdfImages.result') }}
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <HandoffMenu source="doc/pdfExtractImages" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('pdfImages.download') }}
          </button>
        </div>
      </div>
      <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
        {{ result.fileName }} · {{ formatBytes(result.blob.size) }} ·
        {{ t('pdfImages.count', { n: result.count }) }}
      </p>
    </section>
  </div>
</template>
