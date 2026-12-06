<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ImagePlus, Trash2 } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { formatBytes } from '@/utils/format'

const props = defineProps<{
  hint?: string
  accept?: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  file: [file: File]
  clear: []
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const file = ref<File | null>(null)
const previewUrl = ref<string | null>(null)

function revoke() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = null
}

function load(input: File) {
  if (props.disabled) return
  revoke()
  file.value = input
  previewUrl.value = URL.createObjectURL(input)
  emit('file', input)
}

function clear() {
  revoke()
  file.value = null
  emit('clear')
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) load(picked)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  const picked = event.dataTransfer?.files?.[0]
  if (picked) load(picked)
}

function onPaste(event: ClipboardEvent) {
  if (props.disabled) return
  const root = rootRef.value
  const visible = root ? (root.checkVisibility?.() ?? root.offsetParent !== null) : false
  if (!visible || !event.clipboardData) return
  const picked = Array.from(event.clipboardData.files ?? []).find((item) =>
    item.type.startsWith('image/'),
  )
  if (picked) {
    event.preventDefault()
    load(picked)
  }
}

function addFiles(files: File[]) {
  const picked = files.find((item) => item.type.startsWith('image/')) ?? files[0]
  if (picked) load(picked)
}

defineExpose({ addFiles, clear })

onMounted(() => window.addEventListener('paste', onPaste))
onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
  revoke()
})
</script>

<template>
  <div
    v-if="!file"
    ref="rootRef"
    class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition"
    :class="
      dragging
        ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
        : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
    "
    @click="!disabled && inputRef?.click()"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent="onDrop"
  >
    <ImagePlus :size="34" class="text-gray-500 dark:text-gray-400" />
    <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
      {{ t('office.common.upload') }}
    </p>
    <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
      {{ hint || t('office.common.dropHint') }}
    </p>
    <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ t('office.common.pasteHint') }}</p>
    <input
      ref="inputRef"
      type="file"
      :accept="accept || 'image/*'"
      class="hidden"
      @change="onPick"
    />
  </div>

  <div
    v-else
    ref="rootRef"
    class="flex items-center gap-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
  >
    <img
      v-if="previewUrl"
      :src="previewUrl"
      :alt="t('office.scan.imageLabel')"
      class="h-20 w-20 shrink-0 rounded-md border border-gray-200 object-contain dark:border-gray-700"
    />
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-medium text-gray-800 dark:text-gray-200">
        {{ file.name }}
      </p>
      <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ formatBytes(file.size) }}</p>
    </div>
    <button
      type="button"
      class="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
      @click="clear"
    >
      <Trash2 :size="13" />
      {{ t('office.common.clear') }}
    </button>
  </div>
</template>
