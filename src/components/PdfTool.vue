<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import {
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  LoaderCircle,
  Play,
  RotateCw,
  Trash2,
} from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import DocDropZone from '@/components/DocDropZone.vue'
import PdfWatermarkPreview from '@/components/PdfWatermarkPreview.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getFileExt } from '@/utils/format'
import { DOC_FEATURES } from '@/utils/docFeatures'
import {
  compressPdf,
  deletePdfPages,
  encryptPdf,
  extractPdfPages,
  fullPageRange,
  mergePdfs,
  organizePdfPages,
  parsePageRanges,
  PdfEncryptedError,
  probePdf,
  splitPdf,
  unlockPdf,
  watermarkPdf,
  type DocResult,
  type PdfProbe,
  type PdfPageState,
  type PdfWatermarkOptions,
} from '@/utils/pdf'
import { QpdfOperationError } from '@/utils/qpdf'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

interface MergeItem {
  id: string
  file: File
  probe: PdfProbe
}

interface PageItem extends PdfPageState {
  id: string
}

const feature = computed(
  () => DOC_FEATURES.find((item) => item.key === props.feature) ?? DOC_FEATURES[0],
)
const title = computed(() => t(feature.value.labelKey))
const isMerge = computed(() => props.feature === 'pdfMerge')
const isSplit = computed(() => props.feature === 'pdfSplit')
const isCompress = computed(() => props.feature === 'pdfCompress')
const isExtract = computed(() => props.feature === 'pdfExtract')
const isDelete = computed(() => props.feature === 'pdfDelete')
const isUnlock = computed(() => props.feature === 'pdfUnlock')
const isWatermark = computed(() => props.feature === 'pdfWatermark')
const isEncrypt = computed(() => props.feature === 'pdfEncrypt')
const isPages = computed(() => props.feature === 'pdfPages')
const isRange = computed(() => isExtract.value || isDelete.value)

const items = ref<MergeItem[]>([])
const file = ref<File | null>(null)
const fileUrl = ref<string | null>(null)
const probe = ref<PdfProbe | null>(null)
const pages = ref<PageItem[]>([])
const pageThumbs = ref<Record<number, string>>({})
const thumbsLoading = ref(false)
const pagesPreviewUrl = ref<string | null>(null)
const pagesPreviewLoading = ref(false)
let thumbsVersion = 0
let previewVersion = 0
let previewTimer: ReturnType<typeof setTimeout> | null = null
const errorText = ref('')
const isProcessing = ref(false)
const progress = ref(0)
const result = ref<DocResult | null>(null)
const resultUrl = ref<string | null>(null)
const resultKind = ref<'pdf' | 'zip' | 'other'>('other')
let mergeId = 1
let scrollLocked = false
let savedScrollY = 0

function lockPageScroll() {
  if (scrollLocked) return
  scrollLocked = true
  savedScrollY = window.scrollY
  const scroller = document.querySelector<HTMLElement>('[data-content-scroll]')
  if (scroller) scroller.style.overflowY = 'hidden'
  const app = document.getElementById('app')
  if (app) {
    app.style.position = 'fixed'
    app.style.top = `-${savedScrollY}px`
    app.style.left = '0'
    app.style.right = '0'
    app.style.width = '100%'
  }
  document.documentElement.style.overflow = 'hidden'
  const scrollbar = window.innerWidth - document.documentElement.clientWidth
  if (scrollbar > 0) document.documentElement.style.paddingRight = `${scrollbar}px`
}

function unlockPageScroll() {
  if (!scrollLocked) return
  scrollLocked = false
  const scroller = document.querySelector<HTMLElement>('[data-content-scroll]')
  if (scroller) scroller.style.overflowY = ''
  const app = document.getElementById('app')
  if (app) {
    app.style.position = ''
    app.style.top = ''
    app.style.left = ''
    app.style.right = ''
    app.style.width = ''
  }
  document.documentElement.style.overflow = ''
  document.documentElement.style.paddingRight = ''
  window.scrollTo(0, savedScrollY)
}

const pagesPerFile = ref(1)
const onePageEach = ref(true)
const rangeText = ref('')
const unlockPassword = ref('')
const showUnlockPassword = ref(false)
const watermarkText = ref('清砚工具箱')
const watermarkSize = ref(24)
const watermarkOpacity = ref(10)
const watermarkColor = ref('#ff0000')
const watermarkRotation = ref(-45)
const watermarkLayout = ref<PdfWatermarkOptions['layout']>('tile')
const encryptUserPassword = ref('')
const encryptOwnerPassword = ref('')
const showEncryptUserPassword = ref(false)
const showEncryptOwnerPassword = ref(false)

watch(onePageEach, (enabled) => {
  if (enabled) pagesPerFile.value = 1
})
watch(unlockPassword, (value) => {
  if (!value) showUnlockPassword.value = false
})
watch(encryptUserPassword, (value) => {
  if (!value) showEncryptUserPassword.value = false
})
watch(encryptOwnerPassword, (value) => {
  if (!value) showEncryptOwnerPassword.value = false
})
const allowPrint = ref(true)
const allowCopy = ref(false)
const allowModify = ref(false)
const compressOptions = reactive({
  objectStreams: 'generate' as 'generate' | 'preserve' | 'disable',
  compressStreams: true,
  recompressFlate: true,
  removeUnreferenced: true,
  linearize: false,
})

const watermarkLayoutOptions = computed(() => [
  { value: 'tile', label: t('doc.watermarkTile') },
  { value: 'center', label: t('doc.watermarkCenter') },
  { value: 'corner', label: t('doc.watermarkCorner') },
])
const objectStreamOptions = computed(() => [
  { value: 'generate', label: t('doc.objectStreamsGenerate') },
  { value: 'preserve', label: t('doc.objectStreamsPreserve') },
  { value: 'disable', label: t('doc.objectStreamsDisable') },
])

const isPdfFile = (input: File) =>
  /pdf/i.test(input.type) || getFileExt(input.name) === 'pdf'

const pageCount = computed(() => probe.value?.pages ?? 0)
const filePreviewUrl = computed(() => (fileUrl.value ? `${fileUrl.value}#zoom=page-fit` : ''))
const resultPreviewUrl = computed(() => (resultUrl.value ? `${resultUrl.value}#zoom=page-fit` : ''))
const pagesPreviewSrc = computed(() =>
  pagesPreviewUrl.value ? `${pagesPreviewUrl.value}#zoom=page-fit` : 'about:blank',
)
const splitChunks = computed(() =>
  pageCount.value > 0 ? Math.ceil(pageCount.value / Math.max(1, pagesPerFile.value)) : 0,
)

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  result.value = null
  resultUrl.value = null
  resultKind.value = 'other'
}

function clearFile() {
  thumbsVersion++
  pageThumbs.value = {}
  thumbsLoading.value = false
  clearPagesPreview()
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  fileUrl.value = null
  file.value = null
  probe.value = null
  pages.value = []
  rangeText.value = ''
  unlockPassword.value = ''
  showUnlockPassword.value = false
  clearResult()
  errorText.value = ''
}

function initPages() {
  pages.value = Array.from({ length: pageCount.value }, (_, index) => ({
    id: `page-${index}`,
    index,
    rotation: 0,
  }))
}

async function addFiles(files: File[]) {
  errorText.value = ''
  const pdfs = files.filter(isPdfFile)
  if (!pdfs.length) {
    errorText.value = t('doc.unsupportedPdf')
    return
  }
  if (isMerge.value) {
    for (const input of pdfs) {
      try {
        const info = await probePdf(input)
        if (info.encrypted) {
          errorText.value = t('doc.encryptedError')
          continue
        }
        items.value.push({ id: `pdf-${mergeId++}`, file: input, probe: info })
      } catch {
        errorText.value = t('doc.invalidPdf')
      }
    }
    clearResult()
    return
  }

  const input = pdfs[0]
  clearFile()
  file.value = input
  fileUrl.value = URL.createObjectURL(input)
  try {
    const info = await probePdf(input)
    probe.value = info
    if (isRange.value && !info.encrypted) rangeText.value = fullPageRange(info.pages)
    if (isPages.value && !info.encrypted) {
      initPages()
      if (fileUrl.value) void loadPageThumbs(fileUrl.value, info.pages)
    }
    if (isSplit.value) {
      pagesPerFile.value = 1
      onePageEach.value = true
    }
    if (info.encrypted && !isUnlock.value) errorText.value = t('doc.encryptedError')
  } catch {
    errorText.value = t('doc.invalidPdf')
  }
}

async function loadPageThumbs(url: string, count: number) {
  const current = ++thumbsVersion
  pageThumbs.value = {}
  if (!count) return
  thumbsLoading.value = true
  try {
    const { pdfjs } = await import('@/utils/pdfPreview')
    const response = await fetch(url)
    const data = new Uint8Array(await response.arrayBuffer())
    const pdfDoc = await pdfjs.getDocument({ data }).promise
    if (current !== thumbsVersion) {
      pdfDoc.destroy()
      return
    }
    const thumbs: Record<number, string> = {}
    const max = Math.min(count, 60)
    for (let i = 0; i < max; i++) {
      const page = await pdfDoc.getPage(i + 1)
      if (current !== thumbsVersion) {
        pdfDoc.destroy()
        return
      }
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 200 / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      if (ctx) await page.render({ canvasContext: ctx, viewport }).promise
      thumbs[i] = canvas.toDataURL('image/jpeg', 0.82)
    }
    if (current === thumbsVersion) pageThumbs.value = thumbs
    pdfDoc.destroy()
  } catch {
    // 缩略图失败不影响页面管理本身
  } finally {
    if (current === thumbsVersion) thumbsLoading.value = false
  }
}

function clearPagesPreview() {
  if (previewTimer) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
  previewVersion++
  pagesPreviewLoading.value = false
  if (pagesPreviewUrl.value) URL.revokeObjectURL(pagesPreviewUrl.value)
  pagesPreviewUrl.value = null
}

function schedulePagesPreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = null
  if (!isPages.value || !file.value || !pages.value.length) {
    clearPagesPreview()
    return
  }
  previewTimer = setTimeout(() => {
    previewTimer = null
    void rebuildPagesPreview()
  }, 250)
}

/** 按当前页序与旋转重建预览 PDF，让原生预览框实时反映调整结果 */
async function rebuildPagesPreview() {
  const source = file.value
  if (!source || !pages.value.length) return
  const current = ++previewVersion
  const snapshot = pages.value.map(({ index, rotation }) => ({ index, rotation }))
  pagesPreviewLoading.value = true
  try {
    const { blob } = await organizePdfPages(source, snapshot)
    if (current !== previewVersion) return
    const url = URL.createObjectURL(blob)
    if (pagesPreviewUrl.value) URL.revokeObjectURL(pagesPreviewUrl.value)
    pagesPreviewUrl.value = url
  } catch {
    // 预览重建失败不阻断页面编辑
  } finally {
    if (current === previewVersion) pagesPreviewLoading.value = false
  }
}

watch(pages, schedulePagesPreview, { deep: true })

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

function clearItems() {
  items.value = []
  clearResult()
}

function onPagesPerFile(e: Event) {
  const value = Math.round(Number((e.target as HTMLInputElement).value))
  if (!Number.isFinite(value)) return
  pagesPerFile.value = Math.max(1, Math.min(Math.max(1, pageCount.value), value))
}

function useRange(kind: 'all' | 'odd' | 'even') {
  if (kind === 'all') {
    rangeText.value = fullPageRange(pageCount.value)
    return
  }
  const values: number[] = []
  for (let page = 1; page <= pageCount.value; page++) {
    if (kind === 'odd' ? page % 2 === 1 : page % 2 === 0) values.push(page)
  }
  rangeText.value = values.join(',')
}

function movePage(index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= pages.value.length) return
  const list = pages.value
  ;[list[index], list[next]] = [list[next], list[index]]
}

function rotatePage(index: number) {
  const page = pages.value[index]
  if (page) page.rotation = (page.rotation + 90) % 360
}

function onPageRotationChange(index: number, e: Event) {
  const page = pages.value[index]
  if (!page) return
  const input = e.target as HTMLInputElement
  const value = Number(input.value)
  if (!Number.isFinite(value)) {
    input.value = String(page.rotation)
    return
  }
  page.rotation = ((Math.round(value / 90) * 90) % 360 + 360) % 360
  input.value = String(page.rotation)
}

function removePage(index: number) {
  pages.value.splice(index, 1)
}

function resetPages() {
  initPages()
}

function onRangeInput(e: Event) {
  rangeText.value = (e.target as HTMLInputElement).value
}

function onObjectStreamsChange(value: string | number) {
  compressOptions.objectStreams = value as typeof compressOptions.objectStreams
}

function onWatermarkLayoutChange(value: string | number) {
  watermarkLayout.value = value as PdfWatermarkOptions['layout']
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function onWatermarkSize(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(value)) watermarkSize.value = Math.max(1, Math.min(200, Math.round(value)))
}

function syncWatermarkSize(e: Event) {
  ;(e.target as HTMLInputElement).value = String(watermarkSize.value)
}

function syncWatermarkOpacity(e: Event) {
  ;(e.target as HTMLInputElement).value = String(watermarkOpacity.value)
}

function onWatermarkOpacity(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(value)) watermarkOpacity.value = Math.max(0, Math.min(100, Math.round(value)))
}

function onWatermarkRotation(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(value)) watermarkRotation.value = Math.max(-180, Math.min(180, Math.round(value)))
}

function syncWatermarkRotation(e: Event) {
  ;(e.target as HTMLInputElement).value = String(watermarkRotation.value)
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
  if (!isMerge.value && probe.value?.encrypted && !isUnlock.value) {
    errorText.value = t('doc.encryptedError')
    return
  }
  if (isRange.value) {
    const count = parsePageRanges(rangeText.value, pageCount.value).length
    if (!count) {
      errorText.value = t('doc.invalidRange')
      return
    }
    if (isDelete.value && count >= pageCount.value) {
      errorText.value = t('doc.deleteAllError')
      return
    }
  }
  if (isPages.value && !pages.value.length) {
    errorText.value = t('doc.noPages')
    return
  }
  if (isEncrypt.value && !encryptUserPassword.value) return

  isProcessing.value = true
  progress.value = 0
  try {
    let output: DocResult
    if (isMerge.value) {
      output = await mergePdfs(
        items.value.map((item) => item.file),
        (value) => (progress.value = value),
      )
    } else if (isSplit.value && file.value) {
      output = await splitPdf(file.value, pagesPerFile.value, (value) => (progress.value = value))
    } else if (isCompress.value && file.value) {
      progress.value = 0.2
      output = await compressPdf(file.value, { ...compressOptions })
    } else if (isExtract.value && file.value) {
      output = await extractPdfPages(file.value, rangeText.value)
    } else if (isDelete.value && file.value) {
      output = await deletePdfPages(file.value, rangeText.value)
    } else if (isUnlock.value && file.value) {
      progress.value = 0.2
      output = await unlockPdf(file.value, unlockPassword.value)
    } else if (isWatermark.value && file.value) {
      output = await watermarkPdf(
        file.value,
        {
          text: watermarkText.value,
          fontSize: watermarkSize.value,
          opacity: watermarkOpacity.value / 100,
          color: watermarkColor.value,
          rotation: watermarkRotation.value,
          layout: watermarkLayout.value,
        },
        (value) => (progress.value = value),
      )
    } else if (isEncrypt.value && file.value) {
      progress.value = 0.2
      output = await encryptPdf(file.value, {
        userPassword: encryptUserPassword.value,
        ownerPassword: encryptOwnerPassword.value,
        allowPrint: allowPrint.value,
        allowCopy: allowCopy.value,
        allowModify: allowModify.value,
      })
    } else if (isPages.value && file.value) {
      output = await organizePdfPages(
        file.value,
        pages.value.map((page) => ({ index: page.index, rotation: page.rotation })),
      )
    } else {
      throw new Error('unsupported')
    }
    progress.value = 1
    result.value = output
    resultUrl.value = URL.createObjectURL(output.blob)
    resultKind.value = output.blob.type === 'application/pdf' ? 'pdf' : 'zip'
  } catch (error) {
    if (error instanceof PdfEncryptedError) {
      errorText.value = t('doc.encryptedError')
    } else if (error instanceof QpdfOperationError && error.code === 'WRONG_PASSWORD') {
      errorText.value = t('doc.wrongPassword')
    } else {
      errorText.value = t('doc.error')
    }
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

onBeforeUnmount(() => {
  unlockPageScroll()
  clearPagesPreview()
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <DocDropZone
      kind="pdf"
      :multiple="isMerge"
      :disabled="isProcessing"
      @files="addFiles"
    />

    <section
      v-if="isMerge ? items.length > 0 : Boolean(file)"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">{{ title }}</h2>
          <p v-if="isMerge" class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('doc.fileCount', { n: items.length }) }}
          </p>
          <p v-else-if="file && probe" class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file.name }} · {{ formatBytes(file.size) }} ·
            {{ probe.encrypted ? t('doc.encrypted') : t('doc.pageCount', { n: probe.pages }) }}
          </p>
        </div>
        <button
          v-if="isMerge"
          type="button"
          class="clear-btn"
          @click="clearItems"
        >
          {{ t('doc.clear') }}
        </button>
        <button
          v-else
          type="button"
          class="clear-btn"
          @click="clearFile"
        >
          {{ t('doc.clear') }}
        </button>
      </div>

      <p v-if="errorText" class="mt-4 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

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
              {{ t('doc.pageCount', { n: item.probe.pages }) }} · {{ formatBytes(item.file.size) }}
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

      <PdfWatermarkPreview
        v-if="isWatermark && fileUrl && !probe?.encrypted"
        :src="fileUrl"
        :page-count="probe?.pages"
        :options="{
          text: watermarkText,
          fontSize: watermarkSize,
          opacity: watermarkOpacity / 100,
          color: watermarkColor,
          rotation: watermarkRotation,
          layout: watermarkLayout,
        }"
      />
      <div
        v-else-if="fileUrl && !isPages"
        class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-800"
        @mouseenter="lockPageScroll"
        @mouseleave="unlockPageScroll"
      >
        <iframe
          :src="filePreviewUrl"
          :title="file?.name ?? 'PDF'"
          class="h-[700px] w-full bg-gray-100 dark:bg-gray-800"
        ></iframe>
      </div>
      <div
        v-else-if="isPages && fileUrl && pages.length"
        class="relative overflow-hidden rounded-md border border-gray-200 dark:border-gray-800"
        @mouseenter="lockPageScroll"
        @mouseleave="unlockPageScroll"
      >
        <div
          v-if="pagesPreviewLoading"
          class="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-md bg-white/90 px-2 py-1 text-xs text-gray-500 shadow-sm dark:bg-gray-800/90 dark:text-gray-400"
        >
          <LoaderCircle :size="12" class="animate-spin" />
          {{ t('doc.previewLoading') }}
        </div>
        <iframe
          :src="pagesPreviewSrc"
          :title="file?.name ?? 'PDF'"
          class="h-[700px] w-full bg-gray-100 dark:bg-gray-800"
        ></iframe>
      </div>

      <div v-if="!isMerge && !isPages" class="mt-5 flex flex-wrap items-end gap-4">
        <div class="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <template v-if="isSplit">
          <div class="sm:col-span-2 lg:col-span-4">
            <div class="max-w-md">
              <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
                <span>{{ t('doc.pagesPerFile') }}</span>
                <span class="text-xs text-gray-500 dark:text-gray-400">
                  {{ t('doc.splitChunks', { n: splitChunks }) }}
                </span>
              </label>
              <div class="flex h-[38px] items-center gap-3">
                <input
                  :value="pagesPerFile"
                  type="number"
                  min="1"
                  :max="Math.max(1, pageCount)"
                  :disabled="isProcessing || onePageEach"
                  class="w-24 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onPagesPerFile"
                />
                <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                  <ToggleSwitch v-model="onePageEach" :disabled="isProcessing" />
                  {{ t('doc.onePageEach') }}
                </label>
              </div>
            </div>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('doc.splitHint') }}</p>
          </div>
        </template>

        <template v-if="isRange">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.pageRanges') }}
            </label>
            <input
              :value="rangeText"
              type="text"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('doc.pageRangesHint')"
              @focus="($event.target as HTMLInputElement).select()"
              @input="onRangeInput"
            />
            <div class="mt-2 flex flex-wrap gap-2">
              <button type="button" class="doc-chip" @click="useRange('all')">{{ t('doc.allPages') }}</button>
              <button type="button" class="doc-chip" @click="useRange('odd')">{{ t('doc.oddPages') }}</button>
              <button type="button" class="doc-chip" @click="useRange('even')">{{ t('doc.evenPages') }}</button>
            </div>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('doc.pageRangesHint') }}</p>
          </div>
        </template>

        <template v-if="isCompress">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.objectStreams') }}
            </label>
            <SelectField
              :model-value="compressOptions.objectStreams"
              :options="objectStreamOptions"
              :disabled="isProcessing"
              @update:model-value="onObjectStreamsChange"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.compressOptions') }}
            </label>
            <div class="space-y-2">
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="compressOptions.compressStreams"
                  :disabled="isProcessing"
                  @update:model-value="compressOptions.compressStreams = $event"
                />
                {{ t('doc.compressStreams') }}
              </label>
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="compressOptions.recompressFlate"
                  :disabled="isProcessing"
                  @update:model-value="compressOptions.recompressFlate = $event"
                />
                {{ t('doc.recompressFlate') }}
              </label>
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.moreOptions') }}
            </label>
            <div class="space-y-2">
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="compressOptions.removeUnreferenced"
                  :disabled="isProcessing"
                  @update:model-value="compressOptions.removeUnreferenced = $event"
                />
                {{ t('doc.removeUnreferenced') }}
              </label>
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="compressOptions.linearize"
                  :disabled="isProcessing"
                  @update:model-value="compressOptions.linearize = $event"
                />
                {{ t('doc.linearize') }}
              </label>
            </div>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('doc.compressHint') }}</p>
          </div>
        </template>

        <template v-if="isUnlock">
          <div class="sm:col-span-2 lg:col-span-4">
            <div class="max-w-md">
              <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('doc.openPassword') }}
              </label>
              <div class="relative">
                <input
                  v-model="unlockPassword"
                  :type="showUnlockPassword ? 'text' : 'password'"
                  autocomplete="off"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  :class="{ 'pr-10': unlockPassword }"
                  @focus="($event.target as HTMLInputElement).select()"
                />
                <button
                  v-if="unlockPassword"
                  type="button"
                  class="tap-target-sm absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  :aria-label="
                    showUnlockPassword ? t('common.hidePassword') : t('common.showPassword')
                  "
                  @click="showUnlockPassword = !showUnlockPassword"
                >
                  <EyeOff v-if="showUnlockPassword" :size="16" />
                  <Eye v-else :size="16" />
                </button>
              </div>
            </div>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('doc.unlockHint') }}</p>
          </div>
        </template>

        <template v-if="isWatermark">
          <div class="sm:col-span-2 lg:col-span-4">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.watermarkText') }}
            </label>
            <input
              v-model="watermarkText"
              type="text"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="($event.target as HTMLInputElement).select()"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.watermarkSize') }}
            </label>
            <input
              :value="watermarkSize"
              type="number"
              min="1"
              max="200"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="onNumberFocus"
              @input="onWatermarkSize"
              @change="syncWatermarkSize"
            />
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('doc.watermarkOpacity') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="watermarkOpacity"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    :disabled="isProcessing"
                    class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onWatermarkOpacity"
                    @change="syncWatermarkOpacity"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="watermarkOpacity"
                type="range"
                min="0"
                max="100"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onWatermarkOpacity"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.watermarkColor') }}
            </label>
            <ColorPickerField
              :model-value="watermarkColor"
              :disabled="isProcessing"
              @update:model-value="watermarkColor = $event"
            />
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('doc.watermarkRotation') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="watermarkRotation"
                    type="number"
                    min="-180"
                    max="180"
                    step="1"
                    :disabled="isProcessing"
                    class="w-12 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onWatermarkRotation"
                    @change="syncWatermarkRotation"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">°</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="watermarkRotation"
                type="range"
                min="-180"
                max="180"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onWatermarkRotation"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.watermarkLayout') }}
            </label>
            <SelectField
              :model-value="watermarkLayout"
              :options="watermarkLayoutOptions"
              :disabled="isProcessing"
              @update:model-value="onWatermarkLayoutChange"
            />
          </div>
        </template>

        <template v-if="isEncrypt">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.userPassword') }}
            </label>
            <div class="relative">
              <input
                v-model="encryptUserPassword"
                :type="showEncryptUserPassword ? 'text' : 'password'"
                autocomplete="new-password"
                :disabled="isProcessing"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                :class="{ 'pr-10': encryptUserPassword }"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <button
                v-if="encryptUserPassword"
                type="button"
                class="tap-target-sm absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                :aria-label="
                  showEncryptUserPassword ? t('common.hidePassword') : t('common.showPassword')
                "
                @click="showEncryptUserPassword = !showEncryptUserPassword"
              >
                <EyeOff v-if="showEncryptUserPassword" :size="16" />
                <Eye v-else :size="16" />
              </button>
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.ownerPassword') }}
            </label>
            <div class="relative">
              <input
                v-model="encryptOwnerPassword"
                :type="showEncryptOwnerPassword ? 'text' : 'password'"
                autocomplete="new-password"
                :disabled="isProcessing"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                :class="{ 'pr-10': encryptOwnerPassword }"
                :placeholder="t('doc.ownerPasswordHint')"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <button
                v-if="encryptOwnerPassword"
                type="button"
                class="tap-target-sm absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                :aria-label="
                  showEncryptOwnerPassword ? t('common.hidePassword') : t('common.showPassword')
                "
                @click="showEncryptOwnerPassword = !showEncryptOwnerPassword"
              >
                <EyeOff v-if="showEncryptOwnerPassword" :size="16" />
                <Eye v-else :size="16" />
              </button>
            </div>
          </div>
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('doc.permissions') }}
            </label>
            <div class="flex min-h-[38px] flex-wrap items-center gap-4">
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="allowPrint"
                  :disabled="isProcessing"
                  @update:model-value="allowPrint = $event"
                />
                {{ t('doc.allowPrint') }}
              </label>
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="allowCopy"
                  :disabled="isProcessing"
                  @update:model-value="allowCopy = $event"
                />
                {{ t('doc.allowCopy') }}
              </label>
              <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <ToggleSwitch
                  :model-value="allowModify"
                  :disabled="isProcessing"
                  @update:model-value="allowModify = $event"
                />
                {{ t('doc.allowModify') }}
              </label>
            </div>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('doc.encryptHint') }}</p>
          </div>
        </template>
        </div>
        <button
          type="button"
          :disabled="isProcessing || (isEncrypt && !encryptUserPassword)"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ isProcessing ? t('doc.processing') : t('doc.process') }}
        </button>
      </div>

      <div v-if="isProcessing && !isPages && !isMerge" class="mt-3 flex items-center gap-3">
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

      <div v-if="isPages && pages.length" class="mt-5">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('doc.pageOrder') }}</p>
          <button
            type="button"
            :disabled="isProcessing"
            class="clear-btn"
            @click="resetPages"
          >
            {{ t('doc.resetPages') }}
          </button>
        </div>
        <div class="grid max-h-[600px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
          <div
            v-for="(page, index) in pages"
            :key="page.id"
            class="rounded-md border border-gray-200 bg-gray-50 px-2 py-2 text-xs dark:border-gray-800 dark:bg-gray-800/50"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="font-medium text-gray-700 dark:text-gray-200">
                {{ t('doc.pageLabel', { n: page.index + 1 }) }}
              </span>
              <span class="flex items-center">
                <input
                  :value="page.rotation"
                  type="number"
                  min="0"
                  max="270"
                  step="90"
                  :disabled="isProcessing"
                  class="w-9 rounded-md border border-transparent bg-transparent px-0.5 py-0 text-right text-xs text-gray-500 transition hover:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:hover:border-gray-600"
                  @focus="onNumberFocus"
                  @change="onPageRotationChange(index, $event)"
                />
                <span class="text-gray-500 dark:text-gray-400">°</span>
              </span>
            </div>
            <div class="mt-2 flex h-28 items-center justify-center overflow-hidden rounded-md bg-white dark:bg-gray-900">
              <img
                v-if="pageThumbs[page.index]"
                :src="pageThumbs[page.index]"
                alt=""
                class="max-h-24 max-w-full object-contain transition-transform"
                :style="{ transform: `rotate(${page.rotation}deg)` }"
              />
              <div v-else class="flex items-center gap-1 text-gray-500 dark:text-gray-400">
                <LoaderCircle v-if="thumbsLoading" :size="14" class="animate-spin" />
                <span v-else>{{ page.index + 1 }}</span>
              </div>
            </div>
            <div class="mt-2 flex items-center gap-1">
              <button
                type="button"
                :disabled="index === 0"
                class="rounded-md p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('doc.moveUp')"
                @click="movePage(index, -1)"
              >
                <ChevronUp :size="13" />
              </button>
              <button
                type="button"
                :disabled="index === pages.length - 1"
                class="rounded-md p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('doc.moveDown')"
                @click="movePage(index, 1)"
              >
                <ChevronDown :size="13" />
              </button>
              <button
                type="button"
                class="rounded-md p-1 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700"
                :aria-label="t('doc.rotatePage')"
                @click="rotatePage(index)"
              >
                <RotateCw :size="13" />
              </button>
              <button
                type="button"
                class="rounded-md p-1 text-gray-500 hover:bg-red-50 hover:text-red-700 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                :aria-label="t('doc.deletePage')"
                @click="removePage(index)"
              >
                <Trash2 :size="13" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="isPages || isMerge" class="mt-5 flex flex-wrap items-center gap-3">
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
          :disabled="isProcessing || (isEncrypt && !encryptUserPassword)"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ isProcessing ? t('doc.processing') : t('doc.process') }}
        </button>
      </div>
    </section>

    <section
      v-if="result"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('doc.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <div
        v-if="resultKind === 'pdf' && resultUrl"
        class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-800"
        @mouseenter="lockPageScroll"
        @mouseleave="unlockPageScroll"
      >
        <iframe
          :src="resultPreviewUrl"
          title="PDF"
          class="h-[700px] w-full bg-gray-100 dark:bg-gray-800"
        ></iframe>
      </div>
      <p v-else class="rounded-md bg-gray-50 px-4 py-6 text-center text-sm text-gray-500 dark:bg-gray-800/50 dark:text-gray-400">
        {{ t('doc.zipResultHint') }}
      </p>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ result.fileName }} · {{ formatBytes(result.blob.size) }}
        </p>
        <div class="flex items-center gap-2">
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

<style scoped>
.doc-chip {
  border-radius: 0.375rem;
  border: 1px solid rgb(209 213 219);
  padding: 0.125rem 0.5rem;
  font-size: 0.75rem;
  color: rgb(75 85 99);
  transition: background-color 0.15s;
}
.doc-chip:hover {
  background-color: rgb(229 231 235);
}
:global(.dark) .doc-chip {
  border-color: rgb(55 65 81);
  color: rgb(209 213 219);
}
:global(.dark) .doc-chip:hover {
  background-color: rgb(55 65 81);
}
</style>
