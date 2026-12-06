<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, CircleAlert, ImagePlus, LoaderCircle, Plus, Trash2 } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { formatBytes } from '@/utils/format'
import type { ScanInputItem, ScanItemStatus } from '@/types/office'

const props = defineProps<{
  items: ScanInputItem[]
  hint?: string
  /** 自定义首行提示，末尾自动追加蓝色的「点击选择」 */
  prompt?: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  add: [files: File[]]
  remove: [id: number]
  clear: []
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)

function pick() {
  if (!props.disabled) inputRef.value?.click()
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (files.length) emit('add', files)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (props.disabled) return
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (files.length) emit('add', files)
}

function onPaste(event: ClipboardEvent) {
  if (props.disabled) return
  const root = rootRef.value
  const visible = root ? (root.checkVisibility?.() ?? root.offsetParent !== null) : false
  if (!visible || !event.clipboardData) return
  const files = Array.from(event.clipboardData.files ?? []).filter((file) =>
    file.type.startsWith('image/'),
  )
  if (files.length) {
    event.preventDefault()
    emit('add', files)
  }
}

function statusLabel(status: ScanItemStatus): string {
  if (status === 'idle') return t('office.scan.waiting')
  if (status === 'pending') return t('office.scan.decoding')
  if (status === 'done') return t('office.scan.done')
  return t('office.scan.failed')
}

function statusClass(status: ScanItemStatus): string {
  if (status === 'done') return 'text-green-700 dark:text-green-400'
  if (status === 'error') return 'text-red-700 dark:text-red-400'
  return 'text-gray-500 dark:text-gray-400'
}

onMounted(() => window.addEventListener('paste', onPaste))
onBeforeUnmount(() => window.removeEventListener('paste', onPaste))
</script>

<template>
  <div
    ref="rootRef"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent="onDrop"
  >
    <div
      v-if="!items.length"
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition"
      :class="
        dragging
          ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
          : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
      "
      @click="pick"
    >
      <ImagePlus :size="34" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ prompt || t('office.common.upload') }}
        <span class="text-indigo-600 dark:text-indigo-400">{{ t('dropzone.click') }}</span>
      </p>
      <p v-if="hint" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {{ hint }}
      </p>
    </div>

    <div v-else class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('office.scan.selectedCount', { n: items.length }) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="disabled"
            class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-200 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="pick"
          >
            <Plus :size="13" />
            {{ t('office.scan.addImages') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="emit('clear')"
          >
            <Trash2 :size="13" />
            {{ t('office.common.clear') }}
          </button>
        </div>
      </div>

      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <li
          v-for="item in items"
          :key="item.id"
          class="relative flex items-center gap-2.5 rounded-md border border-gray-200 bg-white p-2.5 dark:border-gray-800 dark:bg-gray-900"
        >
          <img
            :src="item.url"
            :alt="item.name"
            class="h-14 w-14 shrink-0 rounded-md border border-gray-100 bg-white object-contain dark:border-gray-700"
          />
          <div class="min-w-0 flex-1 pr-4">
            <p class="truncate text-xs font-medium text-gray-700 dark:text-gray-300">
              {{ item.name }}
            </p>
            <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {{ formatBytes(item.size) }}
            </p>
            <p class="mt-0.5 inline-flex items-center gap-1 text-xs" :class="statusClass(item.status)">
              <LoaderCircle v-if="item.status === 'pending'" :size="11" class="animate-spin" />
              <Check v-else-if="item.status === 'done'" :size="11" />
              <CircleAlert v-else-if="item.status === 'error'" :size="11" />
              {{ statusLabel(item.status) }}
            </p>
          </div>
          <button
            type="button"
            class="tap-target-sm absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-600 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-300"
            :title="t('office.common.remove')"
            :aria-label="t('office.common.remove')"
            @click="emit('remove', item.id)"
          >
            <Trash2 :size="12" />
          </button>
        </li>
      </ul>
    </div>

    <input
      ref="inputRef"
      type="file"
      accept="image/*"
      multiple
      class="hidden"
      @change="onPick"
    />
  </div>
</template>
