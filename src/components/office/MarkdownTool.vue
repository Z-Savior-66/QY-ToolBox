<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  Bold,
  Check,
  Code,
  Copy,
  Download,
  FileDown,
  Heading2,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table,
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
import { buildHtmlDocument, renderMarkdown } from '@/utils/office/markdown'
import { countText } from '@/utils/office/text'

const { t } = useI18n()

const source = ref('')
const renderedHtml = ref('')
const editorRef = ref<HTMLTextAreaElement | null>(null)
const previewRef = ref<HTMLElement | null>(null)
const fileRef = ref<HTMLInputElement | null>(null)
const copiedKey = ref('')
let previewTimer: ReturnType<typeof setTimeout> | null = null
let copyTimer: ReturnType<typeof setTimeout> | null = null

const stats = computed(() => countText(source.value))
const statsText = computed(() =>
  t('office.md.stats', { chars: stats.value.chars, words: stats.value.words }),
)

async function updatePreview() {
  try {
    renderedHtml.value = await renderMarkdown(source.value)
  } catch {
    renderedHtml.value = ''
  }
}

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(() => void updatePreview(), 150)
}

watch(source, schedulePreview)

function insertText(before: string, after = '', placeholder = '') {
  const editor = editorRef.value
  if (!editor) return
  const start = editor.selectionStart
  const end = editor.selectionEnd
  const selected = source.value.slice(start, end) || placeholder
  source.value = source.value.slice(0, start) + before + selected + after + source.value.slice(end)
  const cursorStart = start + before.length
  const cursorEnd = cursorStart + selected.length
  void nextTick(() => {
    editor.focus()
    editor.setSelectionRange(cursorStart, cursorEnd)
  })
}

function prefixLines(prefix: string) {
  const editor = editorRef.value
  if (!editor) return
  const start = editor.selectionStart
  const end = editor.selectionEnd
  const before = source.value.slice(0, start)
  const lineStart = before.lastIndexOf('\n') + 1
  const nextNewline = source.value.indexOf('\n', end)
  const lineEnd = nextNewline === -1 ? source.value.length : nextNewline
  const block = source.value.slice(lineStart, lineEnd)
  const lines = block.split('\n')
  const prefixed = lines.map((line) => `${prefix}${line}`).join('\n')
  source.value = source.value.slice(0, lineStart) + prefixed + source.value.slice(lineEnd)
  void nextTick(() => {
    editor.focus()
    editor.setSelectionRange(lineStart, lineStart + prefixed.length)
  })
}

const toolbar = computed(() => [
  {
    key: 'bold',
    title: t('office.md.bold'),
    icon: Bold,
    action: () => insertText('**', '**', t('office.md.bold')),
  },
  {
    key: 'italic',
    title: t('office.md.italic'),
    icon: Italic,
    action: () => insertText('*', '*', t('office.md.italic')),
  },
  {
    key: 'strike',
    title: t('office.md.strike'),
    icon: Strikethrough,
    action: () => insertText('~~', '~~', t('office.md.strike')),
  },
  {
    key: 'heading',
    title: t('office.md.heading'),
    icon: Heading2,
    action: () => prefixLines('## '),
  },
  {
    key: 'link',
    title: t('office.md.link'),
    icon: Link,
    action: () => insertText('[', '](https://)', t('office.md.insertLink')),
  },
  {
    key: 'code',
    title: t('office.md.code'),
    icon: Code,
    action: () => insertText('`', '`', 'code'),
  },
  {
    key: 'codeBlock',
    title: t('office.md.codeBlock'),
    icon: Code,
    action: () => insertText('\n```\n', '\n```\n', ''),
  },
  {
    key: 'quote',
    title: t('office.md.quote'),
    icon: Quote,
    action: () => prefixLines('> '),
  },
  {
    key: 'list',
    title: t('office.md.list'),
    icon: List,
    action: () => prefixLines('- '),
  },
  {
    key: 'orderedList',
    title: t('office.md.orderedList'),
    icon: ListOrdered,
    action: () => prefixLines('1. '),
  },
  {
    key: 'table',
    title: t('office.md.table'),
    icon: Table,
    action: () =>
      insertText('\n| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |\n', '', ''),
  },
  {
    key: 'divider',
    title: t('office.md.divider'),
    icon: Minus,
    action: () => insertText('\n\n---\n\n', '', ''),
  },
])

function syncScroll() {
  const editor = editorRef.value
  const preview = previewRef.value
  if (!editor || !preview) return
  const editorMax = editor.scrollHeight - editor.clientHeight
  const previewMax = preview.scrollHeight - preview.clientHeight
  if (editorMax <= 0 || previewMax <= 0) return
  preview.scrollTop = (editor.scrollTop / editorMax) * previewMax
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

function downloadMarkdown() {
  downloadBlob(new Blob([source.value], { type: 'text/markdown;charset=utf-8' }), 'document.md')
}

async function copyHtml() {
  await updatePreview()
  await copyValue('html', renderedHtml.value)
}

async function downloadHtml() {
  await updatePreview()
  const title = /^#\s+(.+)$/m.exec(source.value)?.[1]?.trim() || t('office.md.htmlTitle')
  const html = buildHtmlDocument(title, renderedHtml.value)
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'document.html')
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void loadFile(picked)
  input.value = ''
}

async function loadFile(file: File) {
  source.value = await readFileText(file)
}

function addFiles(files: File[]) {
  const picked = files[0]
  if (picked) void loadFile(picked)
}

defineExpose({ addFiles })

useHandoffTarget('office/markdownEditor', (payload) => {
  if (payload.text !== null) {
    source.value = payload.text
    return
  }
  const first = payload.files[0]
  if (first) return loadFile(first)
})

const handoffMeta = computed<HandoffMeta | null>(() =>
  source.value.trim() ? { kind: 'markdown', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!source.value.trim()) throw new Error('没有可发送的内容')
  return { kind: 'markdown', text: source.value, name: 'document.md' }
}

onBeforeUnmount(() => {
  if (previewTimer) clearTimeout(previewTimer)
  if (copyTimer) clearTimeout(copyTimer)
})

void updatePreview()
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-1 rounded-lg border border-gray-200 bg-white p-1.5 dark:border-gray-800 dark:bg-gray-900">
      <button
        v-for="item in toolbar"
        :key="item.key"
        type="button"
        class="tap-target-sm relative inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :title="item.title"
        :aria-label="item.title"
        @click="item.action"
      >
        <component :is="item.icon" :size="16" />
      </button>
      <span class="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700"></span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="fileRef?.click()"
      >
        <Upload :size="14" />
        {{ t('office.md.import') }}
      </button>
      <input
        ref="fileRef"
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        class="hidden"
        @change="onPick"
      />
      <span class="ml-auto pr-1 text-xs text-gray-500 dark:text-gray-400">{{ statsText }}</span>
    </div>

    <div class="grid gap-3 lg:grid-cols-2">
      <div class="flex min-h-0 flex-col rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div class="border-b border-gray-100 px-3 py-2 text-xs font-medium text-gray-500 dark:border-gray-800 dark:text-gray-400">
          {{ t('office.md.editor') }}
        </div>
        <textarea
          ref="editorRef"
          v-model="source"
          class="scrollbar-none min-h-[420px] flex-1 resize-y border-0 bg-transparent px-3 py-2 font-mono text-sm text-gray-800 focus:outline-none dark:text-gray-200"
          :placeholder="t('office.md.placeholder')"
          spellcheck="false"
          @focus="selectAllOnFocus"
          @scroll.passive="syncScroll"
        ></textarea>
      </div>

      <div class="flex min-h-0 flex-col rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div class="border-b border-gray-100 px-3 py-2 text-xs font-medium text-gray-500 dark:border-gray-800 dark:text-gray-400">
          {{ t('office.md.preview') }}
        </div>
        <div
          ref="previewRef"
          class="scrollbar-none min-h-[420px] flex-1 overflow-auto px-4 py-3"
        >
          <!-- eslint-disable vue/no-v-html -->
          <div
            v-if="renderedHtml"
            class="markdown-body"
            v-html="renderedHtml"
          ></div>
          <!-- eslint-enable vue/no-v-html -->
          <p v-else class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('office.md.emptyPreview') }}
          </p>
        </div>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="copyValue('md', source)"
      >
        <Check v-if="copiedKey === 'md'" :size="14" class="text-green-700 dark:text-green-400" />
        <Copy v-else :size="14" />
        {{ copiedKey === 'md' ? t('office.common.copied') : t('office.md.copyMd') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="copyHtml"
      >
        <Check v-if="copiedKey === 'html'" :size="14" class="text-green-700 dark:text-green-400" />
        <Copy v-else :size="14" />
        {{ copiedKey === 'html' ? t('office.common.copied') : t('office.md.copyHtml') }}
      </button>
      <HandoffMenu source="office/markdownEditor" :meta="handoffMeta" :build="buildHandoff" />
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        @click="downloadMarkdown"
      >
        <FileDown :size="14" />
        {{ t('office.md.downloadMd') }}
      </button>
      <button
        type="button"
        :disabled="!renderedHtml"
        class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        @click="downloadHtml"
      >
        <Download :size="14" />
        {{ t('office.md.downloadHtml') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.markdown-body {
  color: #1f2937;
  font-size: 0.9375rem;
  line-height: 1.75;
  word-break: break-word;
}

.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4) {
  margin: 1.2em 0 0.5em;
  font-weight: 600;
  line-height: 1.35;
}

.markdown-body :deep(h1) {
  margin-top: 0;
  font-size: 1.7em;
}

.markdown-body :deep(h2) {
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 0.25em;
  font-size: 1.35em;
}

.markdown-body :deep(h3) {
  font-size: 1.15em;
}

.markdown-body :deep(p),
.markdown-body :deep(ul),
.markdown-body :deep(ol),
.markdown-body :deep(blockquote),
.markdown-body :deep(table),
.markdown-body :deep(pre) {
  margin: 0.8em 0;
}

.markdown-body :deep(ul) {
  list-style: disc;
  padding-left: 1.4em;
}

.markdown-body :deep(ol) {
  list-style: decimal;
  padding-left: 1.4em;
}

.markdown-body :deep(a) {
  color: #2563eb;
  text-decoration: underline;
}

.markdown-body :deep(blockquote) {
  border-left: 4px solid #d1d5db;
  color: #6b7280;
  padding-left: 1em;
}

.markdown-body :deep(code) {
  border-radius: 4px;
  background: #f3f4f6;
  padding: 0.15em 0.35em;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.9em;
}

.markdown-body :deep(pre) {
  overflow: auto;
  border-radius: 8px;
  background: #111827;
  padding: 12px 14px;
  color: #f9fafb;
}

.markdown-body :deep(pre code) {
  background: transparent;
  padding: 0;
  color: inherit;
}

.markdown-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.markdown-body :deep(th),
.markdown-body :deep(td) {
  border: 1px solid #e5e7eb;
  padding: 6px 10px;
  text-align: left;
}

.markdown-body :deep(th) {
  background: #f9fafb;
}

.markdown-body :deep(img) {
  max-width: 100%;
}

.markdown-body :deep(hr) {
  margin: 1.4em 0;
  border: 0;
  border-top: 1px solid #e5e7eb;
}

:global(.dark) .markdown-body {
  color: #e5e7eb;
}

:global(.dark) .markdown-body :deep(h1),
:global(.dark) .markdown-body :deep(h2),
:global(.dark) .markdown-body :deep(h3),
:global(.dark) .markdown-body :deep(h4) {
  color: #f3f4f6;
}

:global(.dark) .markdown-body :deep(h2) {
  border-bottom-color: #374151;
}

:global(.dark) .markdown-body :deep(blockquote) {
  border-left-color: #4b5563;
  color: #9ca3af;
}

:global(.dark) .markdown-body :deep(code) {
  background: #1f2937;
}

:global(.dark) .markdown-body :deep(th),
:global(.dark) .markdown-body :deep(td) {
  border-color: #374151;
}

:global(.dark) .markdown-body :deep(th) {
  background: #1f2937;
}

:global(.dark) .markdown-body :deep(hr) {
  border-top-color: #374151;
}
</style>
