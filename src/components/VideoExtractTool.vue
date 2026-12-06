<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  Clipboard,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  Image as ImageIcon,
  LoaderCircle,
  Music2,
  Play,
  Search,
  Trash2,
  Video,
  Wifi,
  WifiOff,
  X,
} from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import {
  featureByKey,
  isExtractFeatureAvailable,
  isLocalExtractPage,
} from '@/utils/extractFeatures'
import {
  checkService,
  copyText,
  downloadAsset,
  ExtractServiceError,
  extractFirstUrl,
  formatBytes,
  getServiceUrl,
  guessPlatform,
  parseVideo,
  zipImages,
  type DownloadProgress,
  type ExtractImage,
  type ExtractResult,
  type MediaAsset,
} from '@/utils/videoExtract'

const props = defineProps<{
  feature: string
}>()

const { t } = useI18n()

type ResultItem = ExtractResult & { id: string }
type DownloadKind = 'video' | 'music' | 'cover' | 'image' | 'live' | 'zip'

const activeFeature = computed(() => featureByKey(props.feature))
const featureAvailable = computed(() => isExtractFeatureAvailable(props.feature))
const remoteOnly = !isLocalExtractPage()
/** 每个提取项独立保存输入与解析结果，切换平台时不串数据 */
const inputsByFeature = reactive<Record<string, string>>({})
const resultsByFeature = reactive<Record<string, ResultItem[]>>({})
const input = computed({
  get: () => inputsByFeature[props.feature] ?? '',
  set: (value: string) => {
    inputsByFeature[props.feature] = value
  },
})
const results = computed(() => resultsByFeature[props.feature] ?? [])

function resultsFor(feature: string): ResultItem[] {
  let list = resultsByFeature[feature]
  if (!list) {
    list = []
    resultsByFeature[feature] = list
  }
  return list
}

const inputRef = ref<HTMLTextAreaElement | null>(null)
const parsing = ref(false)
let parseController: AbortController | null = null
const preview = ref<ResultItem | null>(null)
const failedCovers = reactive(new Set<string>())
const failedImages = reactive(new Set<string>())
const failedAvatars = reactive(new Set<string>())

const errorTitle = ref('')
const errorDetail = ref('')
const notice = ref<{ text: string; type: 'success' | 'error' } | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | null = null

const serviceUrl = ref(getServiceUrl())
const serviceChecking = ref(false)
const serviceOnline = ref(false)
let lastServiceCheck = 0

const download = reactive({
  id: '',
  kind: 'video' as DownloadKind,
  received: 0,
  total: 0,
  done: 0,
  totalCount: 0,
  phase: 'idle' as 'idle' | 'downloading' | 'zipping' | 'saved' | 'canceled' | 'error',
})
let downloadController: AbortController | null = null
let downloadResetTimer: ReturnType<typeof setTimeout> | null = null

const detected = computed(() => guessPlatform(input.value))
const detectedText = computed(() => {
  if (!detected.value) return ''
  if (detected.value === 'generic') return t('extract.detectedOther')
  return t('extract.detected', { platform: t(featureByKey(detected.value).labelKey) })
})
const placeholder = computed(() => t(`extract.placeholder.${activeFeature.value.key}`))
const canParse = computed(
  () => featureAvailable.value && input.value.trim().length > 0 && !parsing.value,
)
const busy = computed(
  () => download.phase === 'downloading' || download.phase === 'zipping',
)
const downloadPercent = computed(() => {
  if (download.kind === 'zip') {
    return download.totalCount > 0
      ? Math.round((download.done / download.totalCount) * 100)
      : 0
  }
  return download.total > 0
    ? Math.min(100, Math.round((download.received / download.total) * 100))
    : 0
})
function showNotice(text: string, type: 'success' | 'error' = 'success') {
  notice.value = { text, type }
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = null
  }, 3200)
}

function showError(title: string, detail = '') {
  errorTitle.value = title
  errorDetail.value = detail
}

function clearError() {
  errorTitle.value = ''
  errorDetail.value = ''
}

function errorTitleFor(code: string): string {
  const map: Record<string, string> = {
    ENGINE_OFFLINE: 'extract.error.offline',
    RATE_LIMITED: 'extract.error.rateLimited',
    UNSUPPORTED_URL: 'extract.error.unsupported',
    UNSUPPORTED_SOURCE: 'extract.error.unsupported',
    PARSE_FAILED: 'extract.error.parseFailed',
  }
  return t(map[code] || 'extract.error.parseFailed')
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function refreshService() {
  serviceChecking.value = true
  try {
    serviceOnline.value = Boolean(await checkService(serviceUrl.value))
  } finally {
    serviceChecking.value = false
    lastServiceCheck = Date.now()
  }
}

function onWindowFocus() {
  if (document.visibilityState !== 'visible') return
  if (Date.now() - lastServiceCheck < 5000) return
  refreshService()
}

async function pasteFromClipboard() {
  try {
    const text = await navigator.clipboard.readText()
    if (text) {
      input.value = text
      clearError()
      nextTick(() => inputRef.value?.focus())
    }
  } catch {
    showNotice(t('extract.pasteFailed'), 'error')
    inputRef.value?.focus()
  }
}

async function submit() {
  if (parsing.value) return
  if (!featureAvailable.value) {
    showError(t('extract.error.localOnly'))
    return
  }
  const text = input.value.trim()
  if (!text || !extractFirstUrl(text)) {
    showError(t('extract.error.noUrl'))
    inputRef.value?.focus()
    return
  }
  if (!serviceOnline.value) {
    await refreshService()
    if (!serviceOnline.value) {
      showError(t('extract.error.offline'), t('extract.serviceHint'))
      return
    }
  }
  clearError()
  const featureKey = props.feature
  parsing.value = true
  parseController = new AbortController()
  try {
    const data = await parseVideo(serviceUrl.value, text, parseController.signal)
    const list = resultsFor(featureKey)
    list.unshift({
      ...data,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    })
    if (list.length > 10) list.splice(10)
    // 始终清空发起解析的输入框；用户已切换时保留当前提取项的输入
    inputsByFeature[featureKey] = ''
    if (props.feature === featureKey) showNotice(t('extract.parseSuccess'))
  } catch (error) {
    if (error instanceof ExtractServiceError) {
      if (error.code === 'CANCELED') return
      if (error.code === 'ENGINE_OFFLINE') serviceOnline.value = false
      // 后台完成的解析失败只影响发起解析的提取项
      if (props.feature === featureKey) showError(errorTitleFor(error.code), error.message)
    } else {
      if (props.feature === featureKey) {
        showError(t('extract.error.parseFailed'), errorMessage(error))
      }
    }
  } finally {
    parsing.value = false
    parseController = null
  }
}

function cancelParse() {
  parseController?.abort()
}

async function copyValue(value: string) {
  try {
    await copyText(value)
    showNotice(t('extract.copied'))
  } catch {
    showNotice(t('extract.error.copy'), 'error')
  }
}

function coverSrc(item: ResultItem): string | null {
  if (failedCovers.has(item.id)) return null
  return item.cover?.mediaUrl || item.images[0]?.mediaUrl || null
}

function imageSrc(item: ResultItem, image: ExtractImage, index: number): string | null {
  if (failedImages.has(`${item.id}-${index}`)) return null
  return image.mediaUrl
}

function summary(item: ResultItem): string {
  const parts: string[] = []
  if (item.video) parts.push(t('extract.summaryVideo'))
  if (item.music) parts.push(t('extract.summaryAudio'))
  if (item.images.length) parts.push(t('extract.summaryImages', { n: item.images.length }))
  if (item.images.some((image) => image.live)) parts.push(t('extract.summaryLive'))
  return parts.join(' · ')
}

const PLATFORM_BADGE_KEYS: Record<string, string> = {
  douyin: 'extract.badgeDouyin',
  kuaishou: 'extract.badgeKuaishou',
  bilibili: 'extract.badgeBilibili',
  redbook: 'extract.badgeXiaohongshu',
  xiaohongshu: 'extract.badgeXiaohongshu',
  weibo: 'extract.badgeWeibo',
  generic: 'extract.badgeGeneric',
}

function platformBadge(item: ResultItem): string {
  const key = PLATFORM_BADGE_KEYS[String(item.platform)]
  return key ? t(key) : item.platformLabel
}

function openPreview(item: ResultItem) {
  if (!item.video) return
  preview.value = item
}

function closePreview() {
  preview.value = null
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && preview.value) closePreview()
}

function resetDownloadSoon(id: string) {
  if (downloadResetTimer) clearTimeout(downloadResetTimer)
  downloadResetTimer = setTimeout(() => {
    if (download.id === id && (download.phase === 'saved' || download.phase === 'error' || download.phase === 'canceled')) {
      download.phase = 'idle'
    }
  }, 3000)
}

function beginDownload(id: string, kind: DownloadKind) {
  if (downloadResetTimer) clearTimeout(downloadResetTimer)
  Object.assign(download, {
    id,
    kind,
    received: 0,
    total: 0,
    done: 0,
    totalCount: 0,
    phase: kind === 'zip' ? 'zipping' : 'downloading',
  })
  downloadController = new AbortController()
}

async function startDownload(item: ResultItem, asset: MediaAsset, kind: DownloadKind) {
  if (busy.value) return
  beginDownload(item.id, kind)
  try {
    const outcome = await downloadAsset(
      asset,
      (progress: DownloadProgress) => {
        download.received = progress.received
        download.total = progress.total
      },
      downloadController?.signal,
      kind === 'video' || kind === 'music',
    )
    if (outcome === 'canceled') {
      download.phase = 'canceled'
      showNotice(t('extract.downloadCanceled'))
    } else {
      download.phase = 'saved'
      showNotice(`${t('extract.downloadDone')}：${asset.filename}`)
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      download.phase = 'canceled'
      showNotice(t('extract.downloadCanceled'))
    } else {
      download.phase = 'error'
      showError(t('extract.error.download'), errorMessage(error))
    }
  } finally {
    downloadController = null
    resetDownloadSoon(item.id)
  }
}

function zipName(item: ResultItem): string {
  const base = item.title
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 80)
  return `${base || t('extract.resultImages')}.zip`
}

async function startZip(item: ResultItem) {
  if (busy.value || !item.images.length) return
  beginDownload(item.id, 'zip')
  download.totalCount = item.images.length
  try {
    await zipImages(
      item.images,
      zipName(item),
      (done, total) => {
        download.done = done
        download.totalCount = total
      },
      downloadController?.signal,
    )
    download.phase = 'saved'
    showNotice(t('extract.downloadDone'))
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      download.phase = 'canceled'
      showNotice(t('extract.downloadCanceled'))
    } else {
      download.phase = 'error'
      showError(t('extract.error.download'), errorMessage(error))
    }
  } finally {
    downloadController = null
    resetDownloadSoon(item.id)
  }
}

function cancelDownload() {
  downloadController?.abort()
}

function forgetResult(item: ResultItem) {
  failedCovers.delete(item.id)
  failedAvatars.delete(item.id)
  item.images.forEach((_, index) => failedImages.delete(`${item.id}-${index}`))
}

function removeResult(id: string) {
  const list = resultsFor(props.feature)
  const index = list.findIndex((item) => item.id === id)
  if (index < 0) return
  const [removed] = list.splice(index, 1)
  forgetResult(removed)
  if (preview.value?.id === id) preview.value = null
}

function clearResults() {
  const cleared = resultsFor(props.feature)
  resultsByFeature[props.feature] = []
  cleared.forEach(forgetResult)
  preview.value = null
  clearError()
}

watch(
  () => props.feature,
  () => {
    clearError()
    preview.value = null
    nextTick(() => inputRef.value?.focus())
  },
)

watch(preview, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})

onMounted(() => {
  refreshService()
  window.addEventListener('focus', onWindowFocus)
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  parseController?.abort()
  downloadController?.abort()
  window.removeEventListener('focus', onWindowFocus)
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
  if (noticeTimer) clearTimeout(noticeTimer)
  if (downloadResetTimer) clearTimeout(downloadResetTimer)
})
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex min-w-0 items-start gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400"
          >
            <component :is="activeFeature.icon" :size="20" />
          </span>
          <div class="min-w-0">
            <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
              {{ t(activeFeature.labelKey) }}
            </h2>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ t('extract.subtitle') }}
            </p>
          </div>
        </div>
        <span
          class="inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium"
          :class="
            serviceOnline
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
              : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
          "
        >
          <LoaderCircle v-if="serviceChecking" :size="14" class="animate-spin" />
          <Wifi v-else-if="serviceOnline" :size="14" />
          <WifiOff v-else :size="14" />
          {{
            serviceChecking
              ? t('extract.serviceChecking')
              : serviceOnline
                ? t('extract.serviceOnline')
                : t('extract.serviceOffline')
          }}
        </span>
      </div>

      <p
        v-if="remoteOnly"
        class="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
      >
        {{ t('extract.remoteNotice') }}
      </p>

      <div class="mt-4">
        <label
          for="extract-input"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('extract.inputLabel') }}
        </label>
        <div class="relative">
          <textarea
            id="extract-input"
            ref="inputRef"
            v-model="input"
            rows="3"
            :placeholder="placeholder"
            :disabled="parsing || !featureAvailable"
            class="scrollbar-none block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2.5 pr-20 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
            @keydown.enter.ctrl.prevent="submit"
            @keydown.enter.meta.prevent="submit"
            @input="clearError"
          ></textarea>
          <button
            type="button"
            class="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            @click="pasteFromClipboard"
          >
            <Clipboard :size="12" />
            {{ t('extract.paste') }}
          </button>
        </div>
        <div class="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2 text-xs">
            <span class="truncate text-gray-500 dark:text-gray-400">
              {{ t('extract.keyboardHint') }}
            </span>
            <span
              v-if="detectedText"
              class="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              <Search :size="11" />
              {{ detectedText }}
            </span>
          </div>
          <div class="ml-auto flex items-center gap-2">
            <button
              v-if="input"
              type="button"
              class="inline-flex items-center rounded-md px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              @click="input = ''"
            >
              {{ t('extract.clearInput') }}
            </button>
            <button
              v-if="parsing"
              type="button"
              class="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              @click="cancelParse"
            >
              {{ t('extract.cancel') }}
            </button>
            <button
              v-else
              type="button"
              :disabled="!canParse"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="submit"
            >
              <Search :size="16" />
              {{ t('extract.parse') }}
            </button>
          </div>
        </div>
      </div>

    </section>

    <div
      v-if="errorTitle"
      role="alert"
      class="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/30"
    >
      <AlertTriangle :size="18" class="mt-0.5 shrink-0 text-red-700 dark:text-red-400" />
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-red-800 dark:text-red-200">{{ errorTitle }}</p>
        <p v-if="errorDetail" class="mt-1 break-words text-xs leading-relaxed text-red-700 dark:text-red-300">
          {{ errorDetail }}
        </p>
      </div>
      <button
        type="button"
        class="rounded-md p-1 text-red-500 transition hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/40"
        :aria-label="t('extract.dismiss')"
        @click="clearError"
      >
        <X :size="14" />
      </button>
    </div>

    <section
      v-if="results.length"
      class="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <div class="flex items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('extract.results') }}
          </h2>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('extract.resultCount', { n: results.length }) }}
          </span>
        </div>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          @click="clearResults"
        >
          {{ t('extract.clearResults') }}
        </button>
      </div>

      <div class="divide-y divide-gray-100 dark:divide-gray-800">
        <article v-for="item in results" :key="item.id" class="p-4 sm:p-5">
          <div class="flex flex-col gap-4 sm:flex-row">
            <div
              class="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-gray-100 sm:w-52 dark:bg-gray-800"
            >
              <img
                v-if="coverSrc(item)"
                :src="coverSrc(item) || ''"
                :alt="t('extract.coverAlt')"
                class="h-full w-full object-cover"
                loading="lazy"
                @error="failedCovers.add(item.id)"
              />
              <div v-else class="flex h-full w-full flex-col items-center justify-center gap-1 text-gray-500 dark:text-gray-400">
                <ImageIcon :size="24" />
                <span class="text-xs">{{ t('extract.noCover') }}</span>
              </div>
              <span
                class="absolute left-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 text-xs font-medium text-white"
              >
                {{ platformBadge(item) }}
              </span>
              <button
                v-if="item.video"
                type="button"
                class="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition hover:bg-black/20 hover:opacity-100 focus:bg-black/20 focus:opacity-100"
                :aria-label="t('extract.preview')"
                @click="openPreview(item)"
              >
                <span class="flex h-10 w-10 items-center justify-center rounded-full bg-black/60">
                  <Play :size="18" fill="currentColor" />
                </span>
              </button>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="line-clamp-2 text-sm font-semibold leading-relaxed text-gray-900 dark:text-gray-100">
                    {{ item.title }}
                  </h3>
                  <div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                    <span class="inline-flex min-w-0 items-center gap-1.5">
                      <img
                        v-if="item.author.avatar && !failedAvatars.has(item.id)"
                        :src="item.author.avatar"
                        alt=""
                        class="h-4 w-4 shrink-0 rounded-full object-cover"
                        loading="lazy"
                        @error="failedAvatars.add(item.id)"
                      />
                      <span class="truncate">{{ item.author.name || t('extract.unknownAuthor') }}</span>
                    </span>
                    <span class="text-gray-300 dark:text-gray-600">·</span>
                    <a
                      :href="item.sourceUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1 text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                    >
                      {{ t('extract.openSource') }}
                      <ExternalLink :size="11" />
                    </a>
                  </div>
                  <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ summary(item) }}</p>
                </div>
                <button
                  type="button"
                  class="shrink-0 rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  :aria-label="t('extract.remove')"
                  @click="removeResult(item.id)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>

              <div v-if="item.images.length" class="mt-3">
                <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  <div
                    v-for="(image, index) in item.images"
                    :key="`${item.id}-${index}`"
                    class="group relative aspect-square overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800"
                  >
                    <img
                      v-if="imageSrc(item, image, index)"
                      :src="imageSrc(item, image, index) || ''"
                      :alt="t('extract.imageAlt', { n: index + 1 })"
                      class="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                      loading="lazy"
                      @error="failedImages.add(`${item.id}-${index}`)"
                    />
                    <ImageIcon v-else :size="20" class="absolute inset-0 m-auto text-gray-500 dark:text-gray-400" />
                    <div
                      class="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100"
                    >
                      <button
                        type="button"
                        :disabled="busy"
                        class="rounded-md bg-black/50 p-1 text-white transition hover:bg-black/70 disabled:opacity-50"
                        :aria-label="t('extract.downloadImage')"
                        @click="startDownload(item, image, 'image')"
                      >
                        <Download :size="13" />
                      </button>
                      <button
                        v-if="image.live"
                        type="button"
                        :disabled="busy"
                        class="rounded-md bg-black/50 p-1 text-white transition hover:bg-black/70 disabled:opacity-50"
                        :aria-label="t('extract.downloadLive')"
                        @click="startDownload(item, image.live, 'live')"
                      >
                        <Video :size="13" />
                      </button>
                    </div>
                    <span
                      v-if="image.live"
                      class="absolute left-1.5 top-1.5 rounded-md bg-black/60 px-1 py-0.5 text-xs font-medium text-white"
                    >
                      Live
                    </span>
                  </div>
                </div>
                <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    :disabled="busy"
                    class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
                    @click="startZip(item)"
                  >
                    <LoaderCircle
                      v-if="download.id === item.id && download.kind === 'zip' && download.phase === 'zipping'"
                      :size="13"
                      class="animate-spin"
                    />
                    <FolderArchive v-else :size="13" />
                    {{ t('extract.downloadAllImages') }}
                  </button>
                  <span
                    v-if="download.id === item.id && download.kind === 'zip' && download.phase === 'zipping'"
                    class="text-xs text-gray-500 dark:text-gray-400"
                  >
                    {{ t('extract.zipping', { done: download.done, total: download.totalCount }) }}
                  </span>
                </div>
              </div>

              <div v-if="item.video || item.cover || item.music" class="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  v-if="item.video"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  @click="copyValue(item.video.directUrl)"
                >
                  <Copy :size="13" />
                  {{ t('extract.copyLink') }}
                </button>
                <button
                  v-if="item.music"
                  type="button"
                  :disabled="busy"
                  class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  @click="startDownload(item, item.music, 'music')"
                >
                  <Music2 :size="13" />
                  {{ t('extract.downloadAudio') }}
                </button>
                <button
                  v-if="item.cover"
                  type="button"
                  :disabled="busy"
                  class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  @click="startDownload(item, item.cover, 'cover')"
                >
                  <ImageIcon :size="13" />
                  {{ t('extract.downloadCover') }}
                </button>
                <button
                  v-if="item.video"
                  type="button"
                  :disabled="busy"
                  class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  @click="startDownload(item, item.video, 'video')"
                >
                  <LoaderCircle
                    v-if="download.id === item.id && download.kind === 'video' && download.phase === 'downloading'"
                    :size="13"
                    class="animate-spin"
                  />
                  <Download v-else :size="13" />
                  {{
                    download.id === item.id && download.kind === 'video' && download.phase === 'downloading'
                      ? t('extract.downloading')
                      : t('extract.downloadVideo')
                  }}
                </button>
              </div>

              <div
                v-if="download.id === item.id && (download.phase === 'downloading' || download.phase === 'zipping')"
                class="mt-3"
              >
                <div class="flex items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <span>
                    {{
                      download.kind === 'zip'
                        ? t('extract.zipping', { done: download.done, total: download.totalCount })
                        : download.total > 0
                          ? t('extract.fileProgress', {
                              received: formatBytes(download.received),
                              total: formatBytes(download.total),
                            })
                          : t('extract.progressUnknown', { received: formatBytes(download.received) })
                    }}
                  </span>
                  <span class="inline-flex items-center gap-2">
                    <span v-if="download.total > 0 || download.kind === 'zip'">{{ downloadPercent }}%</span>
                    <button
                      type="button"
                      class="text-gray-500 transition hover:text-red-700 dark:text-gray-400 dark:hover:text-red-400"
                      @click="cancelDownload"
                    >
                      {{ t('extract.cancel') }}
                    </button>
                  </span>
                </div>
                <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <div
                    class="h-full rounded-full bg-indigo-600 transition-[width] duration-200 dark:bg-indigo-400"
                    :class="{ 'w-1/3 animate-pulse': download.total === 0 && download.kind !== 'zip' }"
                    :style="download.total > 0 || download.kind === 'zip' ? { width: `${downloadPercent}%` } : undefined"
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>

    <p class="sr-only" aria-live="polite">
      {{ parsing ? t('extract.parsing') : '' }}
    </p>

    <Transition
      enter-active-class="transition ease-out duration-200"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition ease-in duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="notice"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        class="pointer-events-none fixed bottom-16 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg px-4 py-2.5 text-center text-sm font-medium shadow-lg"
        :class="
          notice.type === 'error'
            ? 'bg-red-600 text-white'
            : 'bg-emerald-600 text-white'
        "
      >
        {{ notice.text }}
      </div>
    </Transition>

    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="preview"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          @click.self="closePreview"
        >
          <div class="relative w-full max-w-4xl">
            <button
              type="button"
              class="absolute -top-10 right-0 rounded-full bg-white/10 p-1.5 text-white transition hover:bg-white/20"
              :aria-label="t('extract.previewClose')"
              @click="closePreview"
            >
              <X :size="18" />
            </button>
            <video
              v-if="preview.video"
              :src="preview.video.mediaUrl"
              controls
              autoplay
              playsinline
              class="max-h-[80vh] w-full rounded-lg bg-black"
            ></video>
            <p class="mt-2 truncate text-center text-xs text-white/70">{{ preview.title }}</p>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
