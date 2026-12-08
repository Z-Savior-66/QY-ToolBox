<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import JSZip from 'jszip'
import {
  Archive,
  Download,
  FileArchive,
  LoaderCircle,
  Package,
  Play,
  Trash2,
} from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import {
  downloadBlob,
  getBaseName,
  getExtension,
  readFileBuffer,
} from '@/utils/office/common'
import { formatBytes } from '@/utils/format'
import {
  createTar,
  gzipBytes,
  gunzipBytes,
  isGzip,
  looksLikeTar,
  readTar,
} from '@/utils/archiveExtra'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const isGzipMode = computed(() => props.feature === 'gzip')

type Mode = 'pack' | 'unpack'

interface ResultItem {
  name: string
  blob: Blob
  size: number
}

const mode = ref<Mode>('pack')
const files = ref<File[]>([])
const singleFile = ref<File | null>(null)
const gzipTar = ref(true)
const busy = ref(false)
const dragging = ref(false)
const errorText = ref('')
const results = ref<ResultItem[]>([])
const inputRef = ref<HTMLInputElement | null>(null)

const modeOptions = computed(() =>
  isGzipMode.value
    ? [
        { value: 'pack' as const, label: t('office.archiveExtra.compress') },
        { value: 'unpack' as const, label: t('office.archiveExtra.decompress') },
      ]
    : [
        { value: 'pack' as const, label: t('office.archiveExtra.pack') },
        { value: 'unpack' as const, label: t('office.archiveExtra.unpack') },
      ],
)

const canProcess = computed(() =>
  mode.value === 'pack' ? files.value.length > 0 : singleFile.value !== null,
)

const accept = computed(() =>
  mode.value === 'unpack' ? '.gz,.tgz,.tar,application/gzip,application/x-tar' : undefined,
)

const visibleResults = computed(() => results.value.slice(0, 200))
const totalSize = computed(() => files.value.reduce((sum, file) => sum + file.size, 0))

const hint = computed(() => {
  if (mode.value === 'unpack') return t('office.archiveExtra.unpackHint')
  return isGzipMode.value
    ? t('office.archiveExtra.gzipHint')
    : t('office.archiveExtra.tarHint')
})

const uploadLabel = computed(() => {
  if (mode.value === 'unpack') return t('office.archiveExtra.uploadArchive')
  return isGzipMode.value
    ? t('office.archiveExtra.uploadCompress')
    : t('office.archiveExtra.uploadPack')
})

const totalLabel = computed(() =>
  t('office.archiveExtra.total', {
    count: files.value.length,
    size: formatBytes(totalSize.value),
  }),
)

function clearResult() {
  results.value = []
  errorText.value = ''
}

function reset() {
  mode.value = 'pack'
  files.value = []
  singleFile.value = null
  gzipTar.value = true
  busy.value = false
  errorText.value = ''
  results.value = []
}

watch(
  () => props.feature,
  () => reset(),
)

watch(mode, () => clearResult())

function relativeName(file: File): string {
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath
  return path && path.length ? path : file.name
}

function addFiles(input: File[] | FileList) {
  const list = Array.from(input)
  if (!list.length || busy.value) return
  clearResult()
  if (mode.value === 'unpack') {
    singleFile.value = list[0]
  } else {
    files.value.push(...list)
  }
}

defineExpose({ addFiles })

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.length) addFiles(input.files)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files)
}

function removeFile(index: number) {
  if (busy.value) return
  files.value.splice(index, 1)
  clearResult()
}

function clearFiles() {
  if (busy.value) return
  files.value = []
  clearResult()
}

function clearSingle() {
  if (busy.value) return
  singleFile.value = null
  clearResult()
}

function stripGzipName(name: string): string {
  if (/\.tgz$/i.test(name)) return `${name.slice(0, -4)}.tar`
  if (/\.gz$/i.test(name)) return name.slice(0, -3) || t('office.archiveExtra.decompressed')
  return `${name}.out`
}

function baseName(path: string): string {
  const segments = path.split('/')
  return segments[segments.length - 1] || path
}

async function pack() {
  if (!files.value.length) return
  if (isGzipMode.value) {
    const output: ResultItem[] = []
    for (const file of files.value) {
      const data = new Uint8Array(await readFileBuffer(file))
      const compressed = await gzipBytes(data)
      output.push({
        name: `${file.name}.gz`,
        blob: new Blob([compressed], { type: 'application/gzip' }),
        size: compressed.length,
      })
    }
    results.value = output
    return
  }

  const entries = []
  for (const file of files.value) {
    entries.push({ name: relativeName(file), data: new Uint8Array(await readFileBuffer(file)) })
  }
  const tar = createTar(entries)
  const useGzip = gzipTar.value
  const output = useGzip ? await gzipBytes(tar) : tar
  const base =
    files.value.length === 1 ? getBaseName(files.value[0].name) : t('office.archiveExtra.archiveName')
  results.value = [
    {
      name: useGzip ? `${base}.tar.gz` : `${base}.tar`,
      blob: new Blob([output], {
        type: useGzip ? 'application/gzip' : 'application/x-tar',
      }),
      size: output.length,
    },
  ]
}

async function unpack() {
  const input = singleFile.value
  if (!input) return
  const raw = new Uint8Array(await readFileBuffer(input))
  let name = input.name
  let data = raw
  if (isGzip(raw)) {
    data = await gunzipBytes(raw)
    name = stripGzipName(name)
  }

  const isTarData = getExtension(name) === 'tar' || looksLikeTar(data)
  if (isTarData) {
    const entries = readTar(data)
    if (!entries.length) throw new Error('EMPTY_ARCHIVE')
    results.value = entries.map((entry) => ({
      name: entry.name,
      blob: new Blob([entry.data]),
      size: entry.data.length,
    }))
    return
  }

  if (data === raw) throw new Error('NOT_ARCHIVE')
  results.value = [
    {
      name,
      blob: new Blob([data]),
      size: data.length,
    },
  ]
}

async function process() {
  if (!canProcess.value || busy.value) return
  busy.value = true
  errorText.value = ''
  results.value = []
  try {
    if (mode.value === 'pack') await pack()
    else await unpack()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'EMPTY_ARCHIVE') errorText.value = t('office.archiveExtra.emptyArchive')
    else if (message === 'NOT_ARCHIVE') errorText.value = t('office.archiveExtra.invalid')
    else errorText.value = t('office.archiveExtra.failed')
  } finally {
    busy.value = false
  }
}

function downloadItem(item: ResultItem) {
  downloadBlob(item.blob, baseName(item.name))
}

async function downloadAll() {
  if (!results.value.length) return
  if (results.value.length === 1) {
    downloadItem(results.value[0])
    return
  }
  const zip = new JSZip()
  for (const item of results.value) zip.file(item.name, item.blob)
  const blob = await zip.generateAsync({ type: 'blob' })
  const base = isGzipMode.value ? 'gzip' : 'tar'
  downloadBlob(blob, `${base}-${t('office.archiveExtra.zipSuffix')}.zip`)
}

const startLabel = computed(() =>
  mode.value === 'pack'
    ? isGzipMode.value
      ? t('office.archiveExtra.startCompress')
      : t('office.archiveExtra.startPack')
    : t('office.archiveExtra.startUnpack'),
)
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center gap-3">
        <div class="w-full sm:w-56">
          <SegmentedControl v-model="mode" :options="modeOptions" :disabled="busy" />
        </div>
        <label
          v-if="!isGzipMode && mode === 'pack'"
          class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
        >
          <ToggleSwitch v-model="gzipTar" :disabled="busy" />
          {{ t('office.archiveExtra.tarGzip') }}
        </label>
      </div>

      <div class="mt-4">
        <p class="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ uploadLabel }}
        </p>
        <button
          type="button"
          class="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition disabled:cursor-not-allowed disabled:opacity-60"
          :class="
            dragging
              ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-600 dark:bg-indigo-950/20'
              : 'border-gray-300 bg-gray-50 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/20'
          "
          :disabled="busy"
          @click="inputRef?.click()"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent.stop="onDrop"
        >
          <Archive v-if="isGzipMode" :size="28" class="text-gray-500 dark:text-gray-400" />
          <Package v-else :size="28" class="text-gray-500 dark:text-gray-400" />
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ hint }}</span>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('office.common.dropHint') }}<span class="text-indigo-600 dark:text-indigo-400">{{
              t('dropzone.click')
            }}</span>
          </span>
        </button>
        <input
          ref="inputRef"
          type="file"
          class="hidden"
          :multiple="mode === 'pack'"
          :accept="accept"
          :disabled="busy"
          @change="onPick"
        />
        <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {{ t('office.archiveExtra.localHint') }}
        </p>
      </div>

      <template v-if="mode === 'pack' && files.length">
        <div class="mt-4 flex items-center justify-between gap-2">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ totalLabel }}</p>
          <button type="button" class="clear-btn" :disabled="busy" @click="clearFiles">
            {{ t('office.common.clear') }}
          </button>
        </div>
        <ul
          class="scrollbar-none mt-2 max-h-[320px] overflow-auto rounded-md border border-gray-200 dark:border-gray-800"
        >
          <li
            v-for="(file, index) in files"
            :key="`${file.name}-${index}`"
            class="flex items-center gap-2 border-b border-gray-100 px-2.5 py-1.5 text-sm last:border-b-0 dark:border-gray-800"
          >
            <FileArchive :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
            <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">{{
              file.name
            }}</span>
            <span class="shrink-0 text-xs text-gray-500 dark:text-gray-400">{{
              formatBytes(file.size)
            }}</span>
            <button
              type="button"
              class="tap-target-sm relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :disabled="busy"
              :aria-label="t('office.common.remove')"
              :title="t('office.common.remove')"
              @click="removeFile(index)"
            >
              <Trash2 :size="14" />
            </button>
          </li>
        </ul>
      </template>

      <div
        v-if="mode === 'unpack' && singleFile"
        class="mt-4 flex items-center gap-2 rounded-md border border-gray-200 px-2.5 py-1.5 text-sm dark:border-gray-800"
      >
        <FileArchive :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
        <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">{{
          singleFile.name
        }}</span>
        <span class="shrink-0 text-xs text-gray-500 dark:text-gray-400">{{
          formatBytes(singleFile.size)
        }}</span>
        <button
          type="button"
          class="tap-target-sm relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          :disabled="busy"
          :aria-label="t('office.common.remove')"
          :title="t('office.common.remove')"
          @click="clearSingle"
        >
          <Trash2 :size="14" />
        </button>
      </div>

      <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
        <p v-if="errorText" class="min-w-0 flex-1 text-sm text-red-700 dark:text-red-400">
          {{ errorText }}
        </p>
        <button
          type="button"
          :disabled="!canProcess || busy"
          class="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ busy ? t('office.archiveExtra.processing') : startLabel }}
        </button>
      </div>
    </section>

    <section
      v-if="results.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('office.archiveExtra.results') }}
        </h2>
        <div class="flex items-center gap-2">
          <button type="button" class="clear-btn" @click="clearResult">
            {{ t('common.clearResult') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="downloadAll"
          >
            <Download :size="14" />
            {{
              results.length > 1
                ? t('office.archiveExtra.downloadAll')
                : t('office.common.download')
            }}
          </button>
        </div>
      </div>

      <ul
        class="scrollbar-none mt-3 max-h-[380px] overflow-auto rounded-md border border-gray-200 dark:border-gray-800"
      >
        <li
          v-for="(item, index) in visibleResults"
          :key="`${item.name}-${index}`"
          class="flex items-center gap-2 border-b border-gray-100 px-2.5 py-1.5 text-sm last:border-b-0 dark:border-gray-800"
        >
          <FileArchive :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
          <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">{{
            item.name
          }}</span>
          <span class="shrink-0 text-xs text-gray-500 dark:text-gray-400">{{
            formatBytes(item.size)
          }}</span>
          <button
            type="button"
            class="shrink-0 rounded-md p-1 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            :aria-label="t('office.common.download')"
            :title="t('office.common.download')"
            @click="downloadItem(item)"
          >
            <Download :size="14" />
          </button>
        </li>
      </ul>
      <p v-if="results.length > visibleResults.length" class="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {{ t('office.archiveExtra.more', { n: results.length - visibleResults.length }) }}
      </p>
    </section>
  </div>
</template>
