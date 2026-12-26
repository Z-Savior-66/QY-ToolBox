<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Check, Copy, Download, LoaderCircle, ScanText, X } from 'lucide-vue-next'
import MultiImageInput from '@/components/office/MultiImageInput.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import {
  copyText,
  downloadBlob,
  getBaseName,
  loadImageFromFile,
  canvasFromImage,
  formatDuration,
  isImageFile,
  selectAllOnFocus,
} from '@/utils/office/common'
import {
  createOcrWorker,
  OCR_LANGUAGES,
  recognizeImage,
  type OcrWorker,
} from '@/utils/office/ocr'
import type { OcrProgress, ScanItemStatus } from '@/types/office'

interface OcrItem {
  id: number
  file: File
  name: string
  size: number
  url: string
  status: ScanItemStatus
  text: string
  confidence: number
  duration: number
}

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const items = ref<OcrItem[]>([])
const selectedLangs = ref<string[]>(['chi_sim', 'eng'])
const busy = ref(false)
const stage = ref<'loading' | 'recognizing'>('loading')
const progress = ref(0)
const currentIndex = ref(0)
const currentTotal = ref(0)
const errorText = ref('')
const copiedId = ref<number | null>(null)
let copyTimer: ReturnType<typeof setTimeout> | null = null
let worker: OcrWorker | null = null
let workerKey = ''
let cancelled = false
let nextId = 1

const availableLanguages = computed(() =>
  props.feature === 'multiLangOcr'
    ? OCR_LANGUAGES
    : OCR_LANGUAGES.filter((item) => item.code === 'chi_sim' || item.code === 'eng'),
)
const usesRemote = computed(() =>
  availableLanguages.value.some(
    (item) => item.remote && selectedLangs.value.includes(item.code),
  ),
)
const progressPercent = computed(() => {
  if (stage.value === 'loading') return Math.round(progress.value * 30)
  if (stage.value === 'recognizing') return Math.round(30 + progress.value * 70)
  return 0
})
const stageLabel = computed(() =>
  stage.value === 'recognizing' ? t('office.ocr.stage.recognizing') : t('office.ocr.stage.loading'),
)
const hasResults = computed(() =>
  items.value.some((item) => item.status === 'done' || item.status === 'error'),
)

function toggleLanguage(code: string) {
  if (busy.value) return
  if (selectedLangs.value.includes(code)) {
    selectedLangs.value = selectedLangs.value.filter((item) => item !== code)
  } else {
    selectedLangs.value = [...selectedLangs.value, code]
  }
}

function addFiles(files: File[]) {
  const images = files.filter(isImageFile)
  if (!images.length) return
  for (const file of images) {
    const id = nextId
    nextId += 1
    items.value.push({
      id,
      file,
      name: file.name || `image-${id}`,
      size: file.size,
      url: URL.createObjectURL(file),
      status: 'idle',
      text: '',
      confidence: 0,
      duration: 0,
    })
  }
}

function removeItem(id: number) {
  const index = items.value.findIndex((item) => item.id === id)
  if (index === -1) return
  const [removed] = items.value.splice(index, 1)
  URL.revokeObjectURL(removed.url)
  if (copiedId.value === id) copiedId.value = null
}

function clearAll() {
  for (const item of items.value) URL.revokeObjectURL(item.url)
  items.value = []
  copiedId.value = null
  errorText.value = ''
}

function onProgress(update: OcrProgress) {
  if (cancelled) return
  stage.value = update.stage
  progress.value = update.progress
}

async function getWorker(langs: string[]): Promise<OcrWorker> {
  const key = langs.join('+')
  if (worker && workerKey === key) return worker
  if (worker) {
    await worker.terminate()
    worker = null
    workerKey = ''
  }
  const created = await createOcrWorker(langs, onProgress)
  if (cancelled) {
    await created.terminate()
    throw new Error('CANCELLED')
  }
  worker = created
  workerKey = key
  return created
}

async function recognize() {
  if (busy.value || !items.value.length) return
  if (!selectedLangs.value.length) {
    errorText.value = t('office.ocr.langRequired')
    return
  }
  const targets = items.value.filter((item) => item.status !== 'done')
  if (!targets.length) return
  busy.value = true
  cancelled = false
  errorText.value = ''
  currentIndex.value = 0
  currentTotal.value = targets.length
  progress.value = 0
  stage.value = 'loading'

  try {
    const currentWorker = await getWorker(selectedLangs.value)
    for (const [index, item] of targets.entries()) {
      if (cancelled) return
      currentIndex.value = index + 1
      item.status = 'pending'
      item.text = ''
      item.confidence = 0
      item.duration = 0
      stage.value = 'recognizing'
      progress.value = 0
      const started = performance.now()
      const image = await loadImageFromFile(item.file)
      const canvas = canvasFromImage(image, { maxSide: 2400, whiteBackground: true })
      try {
        const result = await recognizeImage(currentWorker, canvas, onProgress)
        if (cancelled) return
        item.text = result.text.trim()
        item.confidence = result.confidence
        item.status = item.text ? 'done' : 'error'
      } finally {
        canvas.width = 0
        canvas.height = 0
        image.src = ''
        item.duration = (performance.now() - started) / 1000
      }
    }
  } catch (error) {
    if (!cancelled && (error instanceof Error ? error.message : '') !== 'CANCELLED') {
      errorText.value = t('office.ocr.failed')
      for (const item of targets) {
        if (item.status === 'pending') item.status = 'idle'
      }
    }
  } finally {
    busy.value = false
    stage.value = 'loading'
    progress.value = 0
  }
}

async function cancel() {
  cancelled = true
  busy.value = false
  progress.value = 0
  for (const item of items.value) {
    if (item.status === 'pending') item.status = 'idle'
  }
  if (worker) {
    try {
      await worker.terminate()
    } catch {
      // 忽略终止时的异常
    }
    worker = null
    workerKey = ''
  }
}

async function copyItem(item: OcrItem) {
  if (!item.text) return
  try {
    await copyText(item.text)
    copiedId.value = item.id
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedId.value = null
    }, 2000)
  } catch {
    errorText.value = t('office.common.copyFailed')
  }
}

function downloadItem(item: OcrItem) {
  if (!item.text) return
  downloadBlob(
    new Blob([item.text], { type: 'text/plain;charset=utf-8' }),
    `${getBaseName(item.name)}-ocr.txt`,
  )
}

defineExpose({ addFiles })

const handoffSource = computed(() => `office/${props.feature}`)
const handoffMeta: HandoffMeta = { kind: 'text', count: 1 }

function buildItemHandoff(item: OcrItem): HandoffInit {
  if (!item.text) throw new Error('没有可发送的结果')
  return { kind: 'text', text: item.text, name: `${getBaseName(item.name)}-ocr.txt` }
}

// 切换语言后丢弃旧的 worker，避免同时加载多套模型
watch(selectedLangs, () => {
  if (!busy.value && worker) {
    void worker.terminate()
    worker = null
    workerKey = ''
  }
})

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
  cancelled = true
  if (worker) void worker.terminate()
  for (const item of items.value) URL.revokeObjectURL(item.url)
})
</script>

<template>
  <div class="space-y-5">
    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <MultiImageInput
        :items="items"
        :disabled="busy"
        @add="addFiles"
        @remove="removeItem"
        @clear="clearAll"
      />

      <div class="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div class="min-w-0 flex-1">
          <p class="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.ocr.language') }}
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="language in availableLanguages"
              :key="language.code"
              type="button"
              :disabled="busy"
              class="inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-medium transition disabled:opacity-50"
              :class="
                selectedLangs.includes(language.code)
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                  : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
              "
              @click="toggleLanguage(language.code)"
            >
              {{ t(language.labelKey) }}
            </button>
          </div>
          <p v-if="usesRemote" class="mt-2 text-xs text-amber-700 dark:text-amber-400">
            {{ t('office.ocr.remoteHint') }}
          </p>
          <p v-if="errorText" class="mt-2 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            :disabled="!items.length || busy"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            @click="recognize"
          >
            <LoaderCircle v-if="busy" :size="15" class="animate-spin" />
            <ScanText v-else :size="15" />
            {{ busy ? t('office.ocr.recognizing') : t('office.ocr.recognize') }}
          </button>
          <button
            v-if="busy"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="cancel"
          >
            <X :size="14" />
            {{ t('office.ocr.cancel') }}
          </button>
        </div>
      </div>

      <div v-if="busy" class="mt-4">
        <div class="mb-1 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>
            {{ stageLabel }}
            <template v-if="currentTotal > 1">（{{ currentIndex }}/{{ currentTotal }}）</template>
          </span>
          <span>{{ progressPercent }}%</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            class="h-full rounded-full bg-indigo-500 transition-[width] duration-200"
            :style="{ width: `${progressPercent}%` }"
          ></div>
        </div>
      </div>
    </section>

    <section
      v-if="hasResults"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('office.ocr.result') }}
        </h3>
        <span
          v-if="items.filter((item) => item.status === 'done').length"
          class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
        >
          {{ t('office.scan.multiple', { n: items.filter((item) => item.status === 'done').length }) }}
        </span>
      </div>

      <div class="space-y-4">
        <article
          v-for="(item, index) in items.filter((entry) => entry.status === 'done' || entry.status === 'error')"
          :key="item.id"
          class="rounded-lg border border-gray-200 p-4 dark:border-gray-800"
        >
          <div class="mb-2 flex min-w-0 flex-wrap items-center gap-3">
            <span class="text-xs font-medium text-gray-500 dark:text-gray-400">#{{ index + 1 }}</span>
            <span class="min-w-0 flex-1 truncate text-xs text-gray-500 dark:text-gray-400" :title="item.name">
              {{ item.name }}
            </span>
            <span v-if="item.confidence" class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('office.ocr.confidence') }} {{ Math.round(item.confidence) }}%
            </span>
            <span v-if="item.duration" class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('office.ocr.duration') }} {{ formatDuration(item.duration) }}
            </span>
          </div>

          <p v-if="item.status === 'error'" class="py-2 text-sm text-red-700 dark:text-red-400">
            {{ t('office.ocr.empty') }}
          </p>
          <textarea
            v-else
            :value="item.text"
            readonly
            rows="8"
            :placeholder="t('office.ocr.placeholder')"
            class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            @focus="selectAllOnFocus"
          ></textarea>

          <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
            <HandoffMenu
              v-if="item.status === 'done' && item.text"
              :source="handoffSource"
              :meta="handoffMeta"
              :build="() => buildItemHandoff(item)"
            />
            <button
              type="button"
              :disabled="!item.text"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="copyItem(item)"
            >
              <Check v-if="copiedId === item.id" :size="14" class="text-green-700 dark:text-green-400" />
              <Copy v-else :size="14" />
              {{ copiedId === item.id ? t('office.common.copied') : t('office.common.copy') }}
            </button>
            <button
              type="button"
              :disabled="!item.text"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="downloadItem(item)"
            >
              <Download :size="14" />
              {{ t('office.ocr.download') }}
            </button>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
