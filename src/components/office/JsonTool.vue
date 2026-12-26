<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  AlignLeft,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Minimize2,
  SortAsc,
  Upload,
} from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import HandoffMenu from '@/components/HandoffMenu.vue'
import {
  useHandoffTarget,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { copyText, downloadBlob, readFileText, selectAllOnFocus } from '@/utils/office/common'
import {
  jsonValueType,
  parseJson,
  sortJsonKeys,
  type JsonParseResult,
} from '@/utils/office/json'

const { t } = useI18n()

interface TreeRow {
  path: string
  label: string
  depth: number
  type: string
  value: unknown
  childCount: number
  container: boolean
}

const source = ref('')
const fileRef = ref<HTMLInputElement | null>(null)
const collapsed = ref<Set<string>>(new Set())
const copiedKey = ref('')
let copyTimer: ReturnType<typeof setTimeout> | null = null

const MAX_TREE_ROWS = 3000
const MAX_TREE_DEPTH = 80

const parseResult = computed<JsonParseResult | null>(() =>
  source.value.trim() ? parseJson(source.value) : null,
)
const isValid = computed(() => parseResult.value?.ok === true)
const errorMessage = computed(() => {
  const result = parseResult.value
  return result && !result.ok ? result.message : ''
})
const errorLocation = computed(() => {
  const result = parseResult.value
  if (!result || result.ok || !result.line || !result.column) return ''
  return t('office.json.errorAt', { line: result.line, column: result.column })
})
const lineCount = computed(() => (source.value ? source.value.split('\n').length : 0))

function childPath(parent: string, key: string, isArray: boolean) {
  if (isArray) return `${parent}[${key}]`
  return /^[A-Za-z_$][\w$]*$/.test(key)
    ? `${parent}.${key}`
    : `${parent}[${JSON.stringify(key)}]`
}

function flatten(
  value: unknown,
  label: string,
  path: string,
  depth: number,
  out: TreeRow[],
) {
  if (out.length >= MAX_TREE_ROWS) return
  const type = jsonValueType(value)
  const container = type === 'object' || type === 'array'
  const childCount = container ? Object.keys(value as Record<string, unknown>).length : 0
  out.push({ path, label, depth, type, value, childCount, container })
  if (!container || !childCount || depth >= MAX_TREE_DEPTH) return
  if (collapsed.value.has(path)) return
  const isArray = type === 'array'
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (out.length >= MAX_TREE_ROWS) return
    flatten(
      child,
      isArray ? `[${key}]` : key,
      childPath(path, key, isArray),
      depth + 1,
      out,
    )
  }
}

const treeRows = computed<TreeRow[]>(() => {
  const result = parseResult.value
  if (!result?.ok) return []
  const rows: TreeRow[] = []
  flatten(result.value, '$', '$', 0, rows)
  return rows
})
const treeTruncated = computed(() => treeRows.value.length >= MAX_TREE_ROWS)

function toggleRow(row: TreeRow) {
  if (!row.container) return
  const next = new Set(collapsed.value)
  if (next.has(row.path)) next.delete(row.path)
  else next.add(row.path)
  collapsed.value = next
}

function collectContainers(value: unknown, path: string, out: Set<string>, depth = 0) {
  if (depth > MAX_TREE_DEPTH) return
  const type = jsonValueType(value)
  if (type !== 'object' && type !== 'array') return
  const isArray = type === 'array'
  const entries = Object.entries(value as Record<string, unknown>)
  if (!entries.length) return
  out.add(path)
  for (const [key, child] of entries) {
    collectContainers(child, childPath(path, key, isArray), out, depth + 1)
  }
}

function expandAll() {
  collapsed.value = new Set()
}

function collapseAll() {
  const result = parseResult.value
  if (!result?.ok) return
  const paths = new Set<string>()
  collectContainers(result.value, '$', paths)
  collapsed.value = paths
}

function applyTransform(mode: 'format' | 'minify' | 'sort') {
  const result = parseResult.value
  if (!result?.ok) return
  const value = mode === 'sort' ? sortJsonKeys(result.value) : result.value
  source.value = JSON.stringify(value, null, mode === 'minify' ? 0 : 2)
  collapsed.value = new Set()
}

async function copyValue(key: string, value: string) {
  try {
    await copyText(value)
    copiedKey.value = key
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedKey.value = ''
    }, 2000)
  } catch {
    copiedKey.value = ''
  }
}

function downloadJson() {
  downloadBlob(new Blob([source.value], { type: 'application/json;charset=utf-8' }), 'data.json')
}

function clearAll() {
  source.value = ''
  collapsed.value = new Set()
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void loadFile(picked)
  input.value = ''
}

async function loadFile(file: File) {
  source.value = await readFileText(file)
  collapsed.value = new Set()
}

function addFiles(files: File[]) {
  const picked = files[0]
  if (picked) void loadFile(picked)
}

function displayValue(row: TreeRow): string {
  if (row.type === 'string') return JSON.stringify(row.value)
  if (row.type === 'null') return 'null'
  return String(row.value)
}

function containerSummary(row: TreeRow): string {
  return row.type === 'array' ? `[${row.childCount}]` : `{${row.childCount}}`
}

function valueClass(type: string): string {
  if (type === 'string') return 'text-green-700 dark:text-green-400'
  if (type === 'number') return 'text-amber-700 dark:text-amber-400'
  if (type === 'boolean') return 'text-blue-700 dark:text-blue-400'
  if (type === 'null') return 'text-gray-500 italic dark:text-gray-400'
  return 'text-gray-500 dark:text-gray-400'
}

defineExpose({ addFiles })

useHandoffTarget('office/jsonEditor', (payload) => {
  if (payload.text !== null) {
    source.value = payload.text
    collapsed.value = new Set()
    return
  }
  const first = payload.files[0]
  if (first) return loadFile(first)
})

const handoffMeta = computed<HandoffMeta | null>(() =>
  isValid.value ? { kind: 'json', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!source.value.trim()) throw new Error('没有可发送的内容')
  return { kind: 'json', text: source.value, name: 'data.json' }
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-2 dark:border-gray-800 dark:bg-gray-900">
      <button
        type="button"
        :disabled="!isValid"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="applyTransform('format')"
      >
        <AlignLeft :size="14" />
        {{ t('office.json.format') }}
      </button>
      <button
        type="button"
        :disabled="!isValid"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="applyTransform('minify')"
      >
        <Minimize2 :size="14" />
        {{ t('office.json.minify') }}
      </button>
      <button
        type="button"
        :disabled="!isValid"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="applyTransform('sort')"
      >
        <SortAsc :size="14" />
        {{ t('office.json.sortKeys') }}
      </button>
      <span class="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700"></span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="fileRef?.click()"
      >
        <Upload :size="14" />
        {{ t('office.json.import') }}
      </button>
      <input ref="fileRef" type="file" accept=".json,.txt,application/json,text/plain" class="hidden" @change="onPick" />
      <button type="button" class="clear-btn" @click="clearAll">
        {{ t('office.json.clear') }}
      </button>

      <div class="ml-auto flex items-center gap-2 pr-1">
        <span
          v-if="source.trim()"
          class="rounded-md px-2 py-0.5 text-xs font-medium"
          :class="
            isValid
              ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300'
              : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
          "
        >
          {{ isValid ? t('office.json.valid') : t('office.json.invalid') }}
        </span>
        <span v-if="lineCount" class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('office.json.lines', { n: lineCount }) }}
        </span>
        <button
          type="button"
          :disabled="!source"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="copyValue('json', source)"
        >
          <Check v-if="copiedKey === 'json'" :size="13" class="text-green-700 dark:text-green-400" />
          <Copy v-else :size="13" />
          {{ copiedKey === 'json' ? t('office.common.copied') : t('office.json.copy') }}
        </button>
        <HandoffMenu
          source="office/jsonEditor"
          :meta="handoffMeta"
          :build="buildHandoff"
          compact
        />
        <button
          type="button"
          :disabled="!source"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="downloadJson"
        >
          <Download :size="13" />
          {{ t('office.json.download') }}
        </button>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <section class="flex flex-col rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div class="flex items-center justify-between border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
          <span class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
            <Braces :size="15" />
            {{ t('office.json.editor') }}
          </span>
          <span v-if="errorLocation" class="text-xs text-red-700 dark:text-red-400">{{ errorLocation }}</span>
        </div>
        <textarea
          v-model="source"
          rows="22"
          spellcheck="false"
          :placeholder="t('office.json.empty')"
          class="scrollbar-none min-h-[460px] w-full flex-1 resize-y border-0 bg-transparent px-4 py-3 font-mono text-sm leading-6 text-gray-800 focus:outline-none dark:text-gray-200"
          @focus="selectAllOnFocus"
        ></textarea>
        <div class="border-t border-gray-100 px-4 py-2 dark:border-gray-800">
          <p v-if="!source.trim()" class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('office.json.empty') }}
          </p>
          <p v-else-if="isValid" class="text-xs text-green-700 dark:text-green-400">
            {{ t('office.json.valid') }}
          </p>
          <div v-else class="space-y-1">
            <p class="text-xs text-red-700 dark:text-red-400">{{ t('office.json.invalid') }}<template v-if="errorLocation"> · {{ errorLocation }}</template></p>
            <p class="break-all font-mono text-xs text-gray-500 dark:text-gray-400">{{ errorMessage }}</p>
          </div>
        </div>
      </section>

      <section class="flex flex-col rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div class="flex items-center justify-between border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('office.json.tree') }}</span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              :disabled="!treeRows.length"
              class="rounded-md px-1.5 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              @click="expandAll"
            >
              {{ t('office.json.expandAll') }}
            </button>
            <button
              type="button"
              :disabled="!treeRows.length"
              class="rounded-md px-1.5 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              @click="collapseAll"
            >
              {{ t('office.json.collapseAll') }}
            </button>
          </div>
        </div>

        <div v-if="treeRows.length" class="scrollbar-none max-h-[520px] flex-1 overflow-auto py-1">
          <div
            v-for="row in treeRows"
            :key="row.path"
            class="group flex items-start gap-1 py-0.5 pr-1 text-xs hover:bg-gray-100 dark:hover:bg-gray-800/60"
            :class="row.container ? 'cursor-pointer' : ''"
            :style="{ paddingLeft: `${8 + row.depth * 16}px` }"
            @click="toggleRow(row)"
          >
            <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-gray-500 dark:text-gray-400">
              <ChevronDown v-if="row.container && !collapsed.has(row.path) && row.childCount" :size="12" />
              <ChevronRight v-else-if="row.container && row.childCount" :size="12" />
            </span>
            <span class="shrink-0 font-mono font-medium text-indigo-700 dark:text-indigo-300">{{ row.label }}</span>
            <span class="shrink-0 font-mono text-gray-500 dark:text-gray-400">:</span>
            <span
              v-if="row.container"
              class="min-w-0 font-mono text-gray-500 dark:text-gray-400"
            >
              {{ containerSummary(row) }}
            </span>
            <span
              v-else
              class="min-w-0 truncate font-mono"
              :class="valueClass(row.type)"
              :title="displayValue(row)"
            >
              {{ displayValue(row) }}
            </span>
            <button
              type="button"
              class="ml-auto shrink-0 rounded-md p-0.5 text-gray-300 opacity-0 transition group-hover:opacity-100 hover:bg-gray-200 hover:text-gray-600 focus:opacity-100 dark:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
              :title="t('office.json.copyPath')"
              :aria-label="t('office.json.copyPath')"
              @click.stop="copyValue(row.path, row.path)"
            >
              <Check v-if="copiedKey === row.path" :size="12" class="text-green-700 dark:text-green-400" />
              <Copy v-else :size="12" />
            </button>
          </div>
          <p v-if="treeTruncated" class="px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            {{ t('office.json.tooManyRows') }}
          </p>
        </div>
        <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-gray-500 dark:text-gray-400">
          <Braces :size="30" />
          <p class="text-sm">{{ t('office.json.treeEmpty') }}</p>
        </div>
      </section>
    </div>
  </div>
</template>
