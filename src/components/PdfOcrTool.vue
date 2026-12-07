<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, FileSearch, Play, X } from 'lucide-vue-next'
import DocDropZone from '@/components/DocDropZone.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import { probePdf, type PdfProbe } from '@/utils/pdf'
import { makePdfSearchable, type PdfOcrProgress } from '@/utils/pdfOcr'

const { t } = useI18n()

const file = ref<File | null>(null)
const probe = ref<PdfProbe | null>(null)
const chi = ref(true)
const eng = ref(true)
const busy = ref(false)
const cancelled = ref(false)
const progress = ref<PdfOcrProgress | null>(null)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)
const resultTextLength = ref(0)
const resultPages = ref(0)

const languages = computed(() => {
  const list: string[] = []
  if (chi.value) list.push('chi_sim')
  if (eng.value) list.push('eng')
  return list.length ? list : ['eng']
})

const percent = computed(() => {
  const update = progress.value
  if (!update || !update.total) return 0
  const current = update.stage === 'ocr' ? update.progress : 0.5
  return Math.min(100, Math.round(((update.page - 1 + current) / update.total) * 100))
})

const stageText = computed(() => {
  const update = progress.value
  if (!update) return ''
  if (update.stage === 'engine') return t('pdfOcr.engine')
  if (update.stage === 'font') return t('pdfOcr.font')
  if (update.stage === 'ocr') {
    return `${t('pdfOcr.pageProgress', { page: update.page, total: update.total })} · ${Math.round(update.progress * 100)}%`
  }
  return t('pdfOcr.pageProgress', { page: update.page, total: update.total })
})

const isPdf = (input: File) =>
  /pdf/i.test(input.type) || getFileExt(input.name).toLowerCase() === 'pdf'

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
  resultTextLength.value = 0
  resultPages.value = 0
}

function clearFile() {
  if (busy.value) return
  file.value = null
  probe.value = null
  errorText.value = ''
  progress.value = null
  clearResult()
}

async function load(input: File) {
  if (!isPdf(input)) {
    errorText.value = t('doc.unsupportedPdf')
    return
  }
  if (busy.value) return
  clearResult()
  errorText.value = ''
  progress.value = null
  try {
    const info = await probePdf(input)
    file.value = input
    probe.value = info
    if (info.encrypted) errorText.value = t('pdfOcr.encrypted')
  } catch {
    file.value = null
    probe.value = null
    errorText.value = t('pdfOcr.invalid')
  }
}

async function addFiles(files: File[] | FileList) {
  const picked = Array.from(files)[0]
  if (picked) await load(picked)
}

defineExpose({ addFiles })

async function start() {
  if (!file.value || busy.value || probe.value?.encrypted) return
  if (!chi.value && !eng.value) {
    errorText.value = t('pdfOcr.noText')
    return
  }
  busy.value = true
  cancelled.value = false
  errorText.value = ''
  clearResult()
  progress.value = { stage: 'font', page: 0, total: probe.value?.pages ?? 0, progress: 0 }
  try {
    const result = await makePdfSearchable(file.value, {
      languages: languages.value,
      shouldCancel: () => cancelled.value,
      onProgress: (update) => {
        progress.value = update
      },
    })
    if (!result.textLength) {
      errorText.value = t('pdfOcr.noText')
      return
    }
    resultBlob.value = result.blob
    resultUrl.value = URL.createObjectURL(result.blob)
    resultName.value = `${getBaseName(file.value.name)}-可搜索.pdf`
    resultSize.value = result.blob.size
    resultTextLength.value = result.textLength
    resultPages.value = result.pages
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message !== 'CANCELLED') errorText.value = t('pdfOcr.failed')
  } finally {
    busy.value = false
    cancelled.value = false
  }
}

function cancel() {
  cancelled.value = true
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
})
</script>

<template>
  <div class="space-y-5">
    <DocDropZone v-if="!file" kind="pdf" @files="addFiles" />

    <section
      v-if="file"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex min-w-0 flex-wrap items-baseline gap-2">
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

      <p class="text-sm text-gray-600 dark:text-gray-300">{{ t('pdfOcr.hint') }}</p>

      <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div class="min-w-0 space-y-3">
          <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('pdfOcr.languages') }}
          </p>
          <div class="flex flex-wrap gap-x-6 gap-y-2">
            <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <ToggleSwitch v-model="chi" :disabled="busy" />
              {{ t('pdfOcr.langChi') }}
            </label>
            <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <ToggleSwitch v-model="eng" :disabled="busy" />
              {{ t('pdfOcr.langEng') }}
            </label>
          </div>
          <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="busy"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="cancel"
          >
            <X :size="14" />
            {{ t('pdfOcr.cancel') }}
          </button>
          <button
            v-else
            type="button"
            :disabled="probe?.encrypted"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="start"
          >
            <Play :size="14" />
            {{ t('pdfOcr.start') }}
          </button>
        </div>
      </div>

      <div
        v-if="busy"
        class="mt-5 space-y-2"
        role="status"
        aria-live="polite"
      >        <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>{{ stageText }}</span>
          <span>{{ percent }}%</span>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div
            class="h-full rounded-full bg-indigo-500 transition-[width] duration-200 dark:bg-indigo-400"
            :style="{ width: `${percent}%` }"
          ></div>
        </div>
      </div>
    </section>

    <section
      v-if="resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('pdfOcr.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultSize) }} ·
        {{ t('doc.pageCount', { n: resultPages }) }} · {{ resultTextLength }}
        {{ t('pdfOcr.chars') }}
      </p>
      <div class="mt-4 flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('pdfOcr.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
