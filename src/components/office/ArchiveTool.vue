<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import JSZip from 'jszip'
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  Download,
  FileArchive,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  LoaderCircle,
  Trash2,
  X,
} from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import {
  downloadBlob,
  getExtension,
  sanitizeArchivePath,
  selectAllOnFocus,
} from '@/utils/office/common'
import { formatBytes } from '@/utils/format'

type JSZipObject = JSZip.JSZipObject

interface DirectoryHandleLike {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<{ createWritable(): Promise<{ write(data: BlobPart): Promise<void>; close(): Promise<void> }> }>
}

interface DirectoryPickerWindow {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>
}

interface ZipEntry {
  /** 压缩包内的原始路径 */
  name: string
  /** 展示用的安全路径 */
  path: string
  dir: boolean
  size: number
  compressedSize: number
}

interface LocalFileEntry {
  id: number
  file: File
  path: string
  size: number
}

/** 压缩文件列表的树节点，按路径层级还原文件夹结构 */
interface LocalTreeNode {
  path: string
  name: string
  dir: boolean
  children: LocalTreeNode[]
  entry?: LocalFileEntry
}

interface ZipInternalData {
  _data?: { uncompressedSize?: number; compressedSize?: number }
}

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const isUnzip = computed(() => props.feature === 'unzip')

/* ---------- 在线解压 ---------- */
const zipInputRef = ref<HTMLInputElement | null>(null)
const archive = ref<JSZip | null>(null)
const archiveName = ref('')
const archiveSize = ref(0)
const entries = ref<ZipEntry[]>([])
const loading = ref(false)
const loadError = ref('')
const selectedPaths = ref<string[]>([])
const previewEntry = ref<ZipEntry | null>(null)
const previewUrl = ref('')
const previewText = ref('')
const previewKind = ref<'none' | 'text' | 'image' | 'binary' | 'large'>('none')
const previewNote = ref('')
const previewLoading = ref(false)
const extracting = ref(false)
const extractedCount = ref(0)
const extractDone = ref(0)
let previewObjectUrl = ''
let previewToken = 0

const MAX_ARCHIVE_ENTRIES = 5000
const MAX_PREVIEW_BYTES = 2 * 1024 * 1024
const TEXT_PREVIEW_CHARS = 100 * 1024

const fileEntries = computed(() => entries.value.filter((entry) => !entry.dir))
const totalUncompressed = computed(() =>
  fileEntries.value.reduce((sum, entry) => sum + entry.size, 0),
)
const archiveStats = computed(() =>
  t('office.unzip.total', {
    count: fileEntries.value.length,
    size: formatBytes(totalUncompressed.value),
  }),
)
const folderPickerSupported = computed(
  () => typeof (window as unknown as DirectoryPickerWindow).showDirectoryPicker === 'function',
)

function clearPreview() {
  previewToken += 1
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl)
    previewObjectUrl = ''
  }
  previewUrl.value = ''
  previewText.value = ''
  previewNote.value = ''
  previewKind.value = 'none'
}

function resetUnzip() {
  archive.value = null
  archiveName.value = ''
  archiveSize.value = 0
  entries.value = []
  selectedPaths.value = []
  previewEntry.value = null
  loadError.value = ''
  extractDone.value = 0
  extractedCount.value = 0
  clearPreview()
}

function onArchivePick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void loadArchive(picked)
  input.value = ''
}

async function loadArchive(file: File) {
  resetUnzip()
  if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip') {
    loadError.value = t('office.unzip.invalid')
    return
  }
  loading.value = true
  archiveName.value = file.name
  archiveSize.value = file.size
  try {
    const loaded = await JSZip.loadAsync(file, { checkCRC32: false })
    const list: ZipEntry[] = []
    for (const item of Object.values(loaded.files) as JSZipObject[]) {
      const internal = (item as unknown as ZipInternalData)._data
      list.push({
        name: item.name,
        path: sanitizeArchivePath(item.name),
        dir: item.dir,
        size: internal?.uncompressedSize ?? 0,
        compressedSize: internal?.compressedSize ?? 0,
      })
    }
    if (list.length > MAX_ARCHIVE_ENTRIES) {
      loadError.value = t('office.unzip.tooMany', { n: MAX_ARCHIVE_ENTRIES })
      return
    }
    list.sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1
      return a.path.localeCompare(b.path)
    })
    archive.value = loaded
    entries.value = list
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    loadError.value = /encrypt/i.test(message)
      ? t('office.unzip.encrypted')
      : t('office.unzip.invalid')
  } finally {
    loading.value = false
  }
}

function toggleSelect(path: string) {
  selectedPaths.value = selectedPaths.value.includes(path)
    ? selectedPaths.value.filter((item) => item !== path)
    : [...selectedPaths.value, path]
}

function selectAll() {
  selectedPaths.value = fileEntries.value.map((entry) => entry.path)
}

function deselectAll() {
  selectedPaths.value = []
}

function baseNameOf(path: string) {
  return path.split('/').pop() || 'file'
}

async function readEntryBlob(entry: ZipEntry): Promise<Blob | null> {
  const object = archive.value?.file(entry.name)
  if (!object) return null
  return object.async('blob')
}

async function downloadOne(entry: ZipEntry) {
  try {
    const blob = await readEntryBlob(entry)
    if (!blob) return
    downloadBlob(blob, baseNameOf(entry.path))
  } catch {
    loadError.value = t('office.common.error')
  }
}

async function downloadPaths(paths: string[]) {
  if (!archive.value || !paths.length) return
  const selected = fileEntries.value.filter((entry) => paths.includes(entry.path))
  try {
    for (const entry of selected) {
      const blob = await readEntryBlob(entry)
      if (blob) downloadBlob(blob, baseNameOf(entry.path))
      await new Promise((resolve) => setTimeout(resolve, 180))
    }
  } catch {
    loadError.value = t('office.common.error')
  }
}

function downloadSelected() {
  void downloadPaths(selectedPaths.value)
}

function downloadAll() {
  void downloadPaths(fileEntries.value.map((entry) => entry.path))
}

async function extractToFolder() {
  if (!archive.value || extracting.value) return
  const picker = (window as unknown as DirectoryPickerWindow).showDirectoryPicker
  if (!picker) return
  let root: DirectoryHandleLike
  try {
    root = await picker.call(window, { mode: 'readwrite' })
  } catch (error) {
    if ((error as Error).name !== 'AbortError') loadError.value = t('office.common.error')
    return
  }

  extracting.value = true
  extractedCount.value = 0
  extractDone.value = 0
  loadError.value = ''
  try {
    for (const entry of fileEntries.value) {
      const parts = sanitizeArchivePath(entry.path)
        .split('/')
        .filter((part) => part && part !== '.' && part !== '..')
      if (!parts.length) continue
      const fileName = parts.pop()!
      let directory = root
      for (const part of parts) {
        directory = await directory.getDirectoryHandle(part, { create: true })
      }
      const handle = await directory.getFileHandle(fileName, { create: true })
      const writable = await handle.createWritable()
      const blob = await readEntryBlob(entry)
      if (blob) await writable.write(blob)
      await writable.close()
      extractedCount.value += 1
    }
    extractDone.value = extractedCount.value
  } catch {
    loadError.value = t('office.common.error')
  } finally {
    extracting.value = false
  }
}

async function selectEntry(entry: ZipEntry) {
  if (entry.dir) return
  clearPreview()
  const token = previewToken
  previewEntry.value = entry
  previewLoading.value = true
  try {
    const object = archive.value?.file(entry.name)
    if (!object) {
      previewKind.value = 'binary'
      return
    }
    const extension = getExtension(entry.path)
    const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg']
    const textExtensions = [
      'txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'log', 'xml', 'html', 'htm', 'css',
      'js', 'mjs', 'cjs', 'ts', 'vue', 'yaml', 'yml', 'ini', 'toml', 'srt', 'vtt', 'sh',
    ]
    if (entry.size > MAX_PREVIEW_BYTES) {
      previewKind.value = 'large'
      return
    }
    if (imageExtensions.includes(extension)) {
      const blob = await object.async('blob')
      if (token !== previewToken) return
      previewObjectUrl = URL.createObjectURL(
        blob.type ? blob : new Blob([blob], { type: `image/${extension === 'svg' ? 'svg+xml' : extension}` }),
      )
      previewUrl.value = previewObjectUrl
      previewKind.value = 'image'
      return
    }
    if (textExtensions.includes(extension)) {
      let text = await object.async('string')
      if (token !== previewToken) return
      if (text.length > TEXT_PREVIEW_CHARS) {
        text = text.slice(0, TEXT_PREVIEW_CHARS)
        previewNote.value = t('office.unzip.textTooLong')
      }
      previewText.value = text
      previewKind.value = 'text'
      return
    }
    previewKind.value = 'binary'
  } catch {
    if (token === previewToken) previewKind.value = 'binary'
  } finally {
    if (token === previewToken) previewLoading.value = false
  }
}

/* ---------- 在线压缩 ---------- */
const fileInputRef = ref<HTMLInputElement | null>(null)
const folderInputRef = ref<HTMLInputElement | null>(null)
const localFiles = ref<LocalFileEntry[]>([])
const zipName = ref('')
/** 用户手动改过压缩包名称后，不再跟随导入文件自动改名 */
const zipNameTouched = ref(false)
const zipLevel = ref(6)
const zipping = ref(false)
const zipProgress = ref(0)
const zipError = ref('')
const zipDragging = ref(false)
const zipResult = ref<Blob | null>(null)
const zipResultName = ref('')
let fileId = 0

const MAX_ZIP_FILES = 2000
const zipTotalSize = computed(() => localFiles.value.reduce((sum, item) => sum + item.size, 0))
const zipStats = computed(() =>
  t('office.zip.total', {
    count: localFiles.value.length,
    size: formatBytes(zipTotalSize.value),
  }),
)
const zipLevelOptions = computed(() => [
  { value: '0', label: t('office.zip.levelStore') },
  { value: '1', label: t('office.zip.levelFast') },
  { value: '6', label: t('office.zip.levelNormal') },
  { value: '9', label: t('office.zip.levelMax') },
])
const zipLevelModel = computed({
  get: () => String(zipLevel.value),
  set: (value: string) => {
    zipLevel.value = Number(value)
  },
})

/** 按路径层级还原文件夹结构，导入的文件夹不再平铺成一堆文件 */
const localTree = computed<LocalTreeNode[]>(() => {
  const roots: LocalTreeNode[] = []
  const dirMap = new Map<string, LocalTreeNode>()
  for (const entry of localFiles.value) {
    const parts = entry.path.split('/')
    let siblings = roots
    let prefix = ''
    for (let index = 0; index < parts.length - 1; index += 1) {
      prefix = prefix ? `${prefix}/${parts[index]}` : parts[index]
      let node = dirMap.get(prefix)
      if (!node) {
        node = { path: prefix, name: parts[index], dir: true, children: [] }
        dirMap.set(prefix, node)
        siblings.push(node)
      }
      siblings = node.children
    }
    siblings.push({
      path: entry.path,
      name: parts[parts.length - 1],
      dir: false,
      children: [],
      entry,
    })
  }
  const sortNodes = (nodes: LocalTreeNode[]) => {
    nodes.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, 'zh-CN') : a.dir ? -1 : 1))
    nodes.forEach((node) => sortNodes(node.children))
  }
  sortNodes(roots)
  return roots
})

const collapsedDirs = ref<Set<string>>(new Set())
const localRows = computed(() => {
  const rows: Array<{ node: LocalTreeNode; depth: number }> = []
  const walk = (nodes: LocalTreeNode[], depth: number) => {
    for (const node of nodes) {
      rows.push({ node, depth })
      if (node.dir && !collapsedDirs.value.has(node.path)) walk(node.children, depth + 1)
    }
  }
  walk(localTree.value, 0)
  return rows
})

function toggleDir(path: string) {
  const next = new Set(collapsedDirs.value)
  if (next.has(path)) next.delete(path)
  else next.add(path)
  collapsedDirs.value = next
}

/** 删除整个文件夹：移除该路径下所有文件及折叠状态 */
function removeLocalDir(node: LocalTreeNode) {
  const prefix = `${node.path}/`
  localFiles.value = localFiles.value.filter(
    (item) => item.path !== node.path && !item.path.startsWith(prefix),
  )
  const next = new Set(collapsedDirs.value)
  for (const path of next) {
    if (path === node.path || path.startsWith(prefix)) next.delete(path)
  }
  collapsedDirs.value = next
  zipResult.value = null
  syncZipName()
}

function dirFileCount(node: LocalTreeNode): number {
  return node.children.reduce(
    (sum, child) => sum + (child.dir ? dirFileCount(child) : 1),
    0,
  )
}

function uniquePath(path: string, used: Set<string>) {
  if (!used.has(path)) return path
  const extension = getExtension(path)
  const base = extension ? path.slice(0, -(extension.length + 1)) : path
  let index = 2
  let candidate = extension ? `${base} (${index}).${extension}` : `${base} (${index})`
  while (used.has(candidate)) {
    index += 1
    candidate = extension ? `${base} (${index}).${extension}` : `${base} (${index})`
  }
  return candidate
}

/** 用文件列表推断压缩包默认名称：文件夹取根文件夹名，单文件取文件名（去扩展名） */
function inferZipName(entries: LocalFileEntry[]): string {
  if (!entries.length) return ''
  const first = entries[0].path
  if (first.includes('/')) return first.split('/')[0]
  const extension = getExtension(first)
  return extension ? first.slice(0, -(extension.length + 1)) : first
}

function syncZipName() {
  if (!localFiles.value.length) {
    zipName.value = ''
    zipNameTouched.value = false
    return
  }
  if (!zipNameTouched.value) zipName.value = inferZipName(localFiles.value)
}

function addLocalFiles(list: File[]) {
  if (!list.length) return
  const wasEmpty = localFiles.value.length === 0
  const used = new Set(localFiles.value.map((item) => item.path))
  const additions: LocalFileEntry[] = []
  for (const file of list) {
    if (localFiles.value.length + additions.length >= MAX_ZIP_FILES) {
      zipError.value = t('office.zip.tooMany', { n: MAX_ZIP_FILES })
      break
    }
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    const sanitized = sanitizeArchivePath(relative) || file.name
    const path = uniquePath(sanitized, used)
    used.add(path)
    additions.push({ id: fileId++, file, path, size: file.size })
  }
  localFiles.value = [...localFiles.value, ...additions]
  if (wasEmpty) syncZipName()
  zipResult.value = null
}

function onZipNameInput() {
  // 清空输入视为恢复自动命名，之后导入或删除文件时重新推导
  zipNameTouched.value = zipName.value.trim().length > 0
}

function onLocalPick(event: Event) {
  const input = event.target as HTMLInputElement
  addLocalFiles(Array.from(input.files ?? []))
  input.value = ''
}

function onZipDrop(event: DragEvent) {
  zipDragging.value = false
  addLocalFiles(Array.from(event.dataTransfer?.files ?? []))
}

function removeLocalFile(id: number) {
  localFiles.value = localFiles.value.filter((item) => item.id !== id)
  zipResult.value = null
  syncZipName()
}

function clearLocalFiles() {
  localFiles.value = []
  zipResult.value = null
  zipError.value = ''
  collapsedDirs.value = new Set()
  zipName.value = ''
  zipNameTouched.value = false
}

async function compress() {
  if (zipping.value) return
  zipError.value = ''
  if (!localFiles.value.length) {
    zipError.value = t('office.zip.empty')
    return
  }
  const name = (zipName.value.trim() || inferZipName(localFiles.value) || 'archive').replace(/\.zip$/i, '')
  if (!name) {
    zipError.value = t('office.zip.emptyName')
    return
  }
  zipping.value = true
  zipProgress.value = 0
  zipResult.value = null
  try {
    const zip = new JSZip()
    for (const item of localFiles.value) {
      zip.file(item.path, item.file)
    }
    const blob = await zip.generateAsync(
      {
        type: 'blob',
        compression: zipLevel.value === 0 ? 'STORE' : 'DEFLATE',
        compressionOptions: { level: zipLevel.value },
      },
      (metadata) => {
        zipProgress.value = metadata.percent
      },
    )
    zipResult.value = blob
    zipResultName.value = `${name}.zip`
  } catch {
    zipError.value = t('office.common.error')
  } finally {
    zipping.value = false
  }
}

function downloadZip() {
  if (!zipResult.value) return
  downloadBlob(zipResult.value, zipResultName.value)
}

function addFiles(files: File[]) {
  if (isUnzip.value) {
    const picked = files.find((file) => /\.zip$/i.test(file.name))
    if (picked) void loadArchive(picked)
    return
  }
  addLocalFiles(files)
}

defineExpose({ addFiles })

watch(
  () => props.feature,
  () => {
    resetUnzip()
    clearLocalFiles()
    zipLevel.value = 6
  },
)

watch([zipName, zipLevel], () => {
  zipResult.value = null
})

onBeforeUnmount(() => {
  clearPreview()
})
</script>

<template>
  <div v-if="isUnzip" class="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div>
        <p class="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.unzip.upload') }}
        </p>
        <button
          type="button"
          class="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/20"
          @click="zipInputRef?.click()"
        >
          <FileArchive :size="28" class="text-gray-500 dark:text-gray-400" />
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ archiveName || t('office.unzip.hint') }}
          </span>
          <span v-if="archiveName" class="text-xs text-gray-500 dark:text-gray-400">
            {{ formatBytes(archiveSize) }}
          </span>
          <span v-else class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('office.common.dropHint') }}<span class="text-indigo-600 dark:text-indigo-400">{{
              t('dropzone.click')
            }}</span>
          </span>
        </button>
        <input
          ref="zipInputRef"
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          class="hidden"
          @change="onArchivePick"
        />
      </div>

      <div v-if="loading" class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <LoaderCircle :size="15" class="animate-spin" />
        {{ t('office.unzip.loading') }}
      </div>

      <p v-if="loadError" class="text-sm text-red-700 dark:text-red-400">{{ loadError }}</p>

      <template v-if="entries.length">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ archiveStats }}</p>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-md px-1.5 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              @click="selectedPaths.length === fileEntries.length ? deselectAll() : selectAll()"
            >
              {{ selectedPaths.length === fileEntries.length ? t('office.unzip.deselectAll') : t('office.unzip.selectAll') }}
            </button>
          </div>
        </div>

        <div class="scrollbar-none max-h-[380px] overflow-auto rounded-md border border-gray-200 dark:border-gray-800">
          <div
            v-for="entry in entries"
            :key="entry.name"
            class="relative flex items-center gap-2 border-b border-gray-100 px-2.5 py-1.5 text-sm last:border-b-0 dark:border-gray-800"
            :class="
              previewEntry?.name === entry.name
                ? 'bg-indigo-50 dark:bg-indigo-950/40'
                : entry.dir
                  ? 'bg-gray-50/60 dark:bg-gray-800/40'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-800/60'
            "
            :role="entry.dir ? undefined : 'button'"
            :tabindex="entry.dir ? undefined : 0"
            @click="selectEntry(entry)"
            @keydown.enter="selectEntry(entry)"
          >
            <input
              v-if="!entry.dir"
              type="checkbox"
              class="h-3.5 w-3.5 shrink-0 rounded-md border-gray-300 accent-indigo-600"
              :checked="selectedPaths.includes(entry.path)"
              @click.stop
              @change="toggleSelect(entry.path)"
            />
            <span v-else class="w-3.5 shrink-0"></span>
            <Folder v-if="entry.dir" :size="15" class="shrink-0 text-amber-500" />
            <ImageIcon
              v-else-if="/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(entry.path)"
              :size="15"
              class="shrink-0 text-purple-500"
            />
            <FileText v-else :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
            <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">
              {{ entry.path }}
            </span>
            <span v-if="!entry.dir" class="shrink-0 text-xs text-gray-500 dark:text-gray-400">
              {{ formatBytes(entry.size) }}
            </span>
            <button
              v-if="!entry.dir"
              type="button"
              class="shrink-0 rounded-md p-1 text-gray-500 transition dark:text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              :title="t('office.unzip.download')"
              :aria-label="t('office.unzip.download')"
              @click.stop="downloadOne(entry)"
            >
              <Download :size="14" />
            </button>
          </div>
        </div>

        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('office.unzip.multiHint') }}</p>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <p
            v-if="selectedPaths.length"
            class="mr-auto shrink-0 text-xs text-gray-500 dark:text-gray-400"
          >
            {{ t('office.unzip.selected', { n: selectedPaths.length }) }}
          </p>
          <div class="flex items-center justify-end gap-1">
            <button
              type="button"
              class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-gray-300 bg-white px-1.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="downloadAll"
            >
              <Download :size="13" />
              {{ t('office.unzip.extractAll') }}
            </button>
            <button
              v-if="folderPickerSupported"
              type="button"
              :disabled="extracting"
              class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-gray-300 bg-white px-1.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="extractToFolder"
            >
              <LoaderCircle v-if="extracting" :size="13" class="animate-spin" />
              <FolderOpen v-else :size="13" />
              {{ extracting ? t('office.unzip.extracting') : t('office.unzip.extractFolder') }}
            </button>
            <button
              type="button"
              :disabled="!selectedPaths.length"
              class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-transparent bg-indigo-600 px-1.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="downloadSelected"
            >
              <Download :size="13" />
              {{ t('office.unzip.downloadSelected') }}
              <span v-if="selectedPaths.length">({{ selectedPaths.length }})</span>
            </button>
          </div>
        </div>
        <p v-if="extractDone" class="text-xs text-green-700 dark:text-green-400">
          {{ t('office.unzip.extractDone', { n: extractDone }) }}
        </p>
      </template>

      <p v-else-if="!loading && !loadError && !archiveName" class="text-xs text-gray-500 dark:text-gray-400">
        {{ t('office.unzip.hint') }}
      </p>
      <p v-else-if="!loading && !loadError" class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('office.unzip.empty') }}
      </p>
    </section>

    <section class="flex min-h-[320px] flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="mb-3 flex items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {{ t('office.unzip.preview') }}
        </h3>
        <button
          v-if="previewEntry"
          type="button"
          class="tap-target-sm relative rounded-md p-1 text-gray-500 transition dark:text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :aria-label="t('office.common.close')"
          @click="previewEntry = null; clearPreview()"
        >
          <X :size="15" />
        </button>
      </div>

      <div v-if="previewLoading" class="flex flex-1 items-center justify-center text-sm text-gray-500 dark:text-gray-400">
        <LoaderCircle :size="18" class="mr-2 animate-spin" />
        {{ t('office.common.processing') }}
      </div>
      <div v-else-if="previewKind === 'image'" class="flex flex-1 items-start justify-center overflow-auto">
        <img :src="previewUrl" :alt="previewEntry?.path" class="max-h-[460px] max-w-full rounded-md border border-gray-200 object-contain dark:border-gray-800" />
      </div>
      <div v-else-if="previewKind === 'text'" class="flex min-h-0 flex-1 flex-col">
        <pre class="scrollbar-none max-h-[500px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-gray-700 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-300">{{ previewText }}</pre>
        <p v-if="previewNote" class="mt-2 text-xs text-amber-700 dark:text-amber-400">{{ previewNote }}</p>
      </div>
      <div v-else-if="previewKind === 'binary'" class="flex flex-1 items-center justify-center text-sm text-gray-500 dark:text-gray-400">
        {{ t('office.unzip.binary') }}
      </div>
      <div v-else-if="previewKind === 'large'" class="flex flex-1 items-center justify-center text-sm text-gray-500 dark:text-gray-400">
        {{ t('office.unzip.fileTooLarge') }}
      </div>
      <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 text-gray-500 dark:text-gray-400">
        <Archive :size="30" />
        <p class="text-sm">{{ t('office.unzip.selectHint') }}</p>
      </div>
    </section>
  </div>

  <div v-else class="space-y-5">
    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div
        class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-7 text-center transition"
        :class="
          zipDragging
            ? 'border-indigo-400 bg-indigo-50/60 dark:border-indigo-600 dark:bg-indigo-950/30'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
        "
        @click="fileInputRef?.click()"
        @dragover.prevent="zipDragging = true"
        @dragleave.prevent="zipDragging = false"
        @drop.prevent="onZipDrop"
      >
        <FolderPlus :size="28" class="text-gray-500 dark:text-gray-400" />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('office.zip.upload') }}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('office.common.dropHint') }}<span class="text-indigo-600 dark:text-indigo-400">{{
            t('dropzone.click')
          }}</span>
        </p>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-gray-500 dark:hover:bg-gray-700"
          @click.stop="folderInputRef?.click()"
        >
          <FolderOpen :size="14" />
          {{ t('office.zip.addFolder') }}
        </button>
      </div>
      <!-- 隐藏输入放在拖拽区之外，避免其 click 事件冒泡触发文件选择 -->
      <input ref="fileInputRef" type="file" multiple class="hidden" @change="onLocalPick" />
      <input
        ref="folderInputRef"
        type="file"
        webkitdirectory
        multiple
        class="hidden"
        @change="onLocalPick"
      />

      <template v-if="localFiles.length">
        <div class="mt-4 flex items-center justify-between gap-2">
          <p class="text-xs text-gray-500 dark:text-gray-400">{{ zipStats }}</p>
          <button
            type="button"
            class="clear-btn"
            @click="clearLocalFiles"
          >
            {{ t('office.common.clear') }}
          </button>
        </div>
        <div class="scrollbar-none mt-2 max-h-[320px] overflow-auto rounded-md border border-gray-200 dark:border-gray-800">
          <div
            v-for="row in localRows"
            :key="row.node.path"
            class="relative flex items-center gap-2 border-b border-gray-100 px-2.5 py-1.5 text-sm last:border-b-0 dark:border-gray-800"
            :style="{ paddingLeft: `${10 + row.depth * 16}px` }"
          >
            <template v-if="row.node.dir">
              <button
                type="button"
                class="no-press-scale flex min-w-0 flex-1 items-center gap-2 text-left"
                :aria-expanded="!collapsedDirs.has(row.node.path)"
                @click="toggleDir(row.node.path)"
              >
                <ChevronRight
                  :size="14"
                  class="shrink-0 text-gray-500 transition-transform dark:text-gray-400"
                  :class="collapsedDirs.has(row.node.path) ? '' : 'rotate-90'"
                />
                <Folder :size="15" class="shrink-0 text-amber-500 dark:text-amber-400" />
                <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">
                  {{ row.node.name }}
                </span>
                <span class="shrink-0 text-xs text-gray-500 dark:text-gray-400">{{ dirFileCount(row.node) }}</span>
              </button>
              <button
                type="button"
                class="tap-target-sm relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-red-50 dark:text-gray-400 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                :aria-label="`${t('office.common.remove')} ${row.node.name}`"
                :title="t('office.common.remove')"
                @click="removeLocalDir(row.node)"
              >
                <Trash2 :size="14" />
              </button>
            </template>
            <template v-else>
              <span class="w-[14px] shrink-0"></span>
              <FileText :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
              <span class="min-w-0 flex-1 break-words text-gray-700 dark:text-gray-300">
                {{ row.node.name }}
              </span>
              <span class="shrink-0 text-xs text-gray-500 dark:text-gray-400">{{ formatBytes(row.node.entry!.size) }}</span>
              <button
                type="button"
                class="tap-target-sm relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-red-50 dark:text-gray-400 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                :aria-label="`${t('office.common.remove')} ${row.node.name}`"
                :title="t('office.common.remove')"
                @click="removeLocalFile(row.node.entry!.id)"
              >
                <Trash2 :size="14" />
              </button>
            </template>
          </div>
        </div>
      </template>
      <p v-else class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('office.zip.empty') }}</p>

      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.zip.name') }}
          </span>
          <div class="flex items-center rounded-md border border-gray-300 bg-white shadow-sm focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800">
            <input
              v-model="zipName"
              type="text"
              class="min-w-0 flex-1 rounded-l-md bg-transparent px-3 py-2 text-sm text-gray-900 focus:outline-none dark:text-gray-100"
              :placeholder="t('office.zip.namePlaceholder')"
              @input="onZipNameInput"
              @focus="selectAllOnFocus"
            />
            <span class="shrink-0 pr-3 text-xs text-gray-500 dark:text-gray-400">.zip</span>
          </div>
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.zip.level') }}
          </span>
          <SelectField v-model="zipLevelModel" :options="zipLevelOptions" />
        </label>
      </div>

      <p class="mt-4 text-xs text-gray-500 dark:text-gray-400">{{ t('office.zip.localHint') }}</p>
      <div class="mt-2 flex flex-wrap items-center gap-3">
        <span v-if="zipping" class="text-sm text-gray-500 dark:text-gray-400">{{ Math.round(zipProgress) }}%</span>
        <template v-if="zipResult && !zipping">
          <span class="inline-flex items-center gap-1 text-sm text-green-700 dark:text-green-400">
            <CheckCircle2 :size="15" />
            {{ t('office.zip.done') }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-green-300 bg-green-50 px-3 py-1.5 text-sm font-medium text-green-700 transition hover:bg-green-100 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300 dark:hover:bg-green-900/40"
            @click="downloadZip"
          >
            <Download :size="14" />
            {{ t('office.zip.download') }}
          </button>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ zipResultName }} · {{ formatBytes(zipResult.size) }}
          </span>
        </template>
        <button
          type="button"
          :disabled="zipping || !localFiles.length"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="compress"
        >
          <LoaderCircle v-if="zipping" :size="15" class="animate-spin" />
          <Archive v-else :size="15" />
          {{ zipping ? t('office.zip.compressing') : t('office.zip.compress') }}
        </button>
      </div>
      <div v-if="zipping" class="mt-3 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
        <div
          class="h-full rounded-full bg-indigo-500 transition-[width] duration-200"
          :style="{ width: `${zipProgress}%` }"
        ></div>
      </div>
      <p v-if="zipError" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ zipError }}</p>
    </section>
  </div>
</template>
