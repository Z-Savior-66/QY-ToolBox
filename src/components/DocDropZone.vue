<script setup lang="ts">
import { computed, ref } from 'vue'
import { FileSpreadsheet, FileText } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{
  kind: 'pdf' | 'excel'
  multiple?: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'files', files: File[]): void
}>()

const { t } = useI18n()
const inputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)

const hint = computed(() => {
  if (props.kind === 'pdf') {
    return props.multiple ? t('doc.dropPdfHint') : t('doc.dropPdfSingleHint')
  }
  return props.multiple ? t('doc.dropExcelHint') : t('doc.dropExcelSingleHint')
})

const accept =
  props.kind === 'pdf'
    ? '.pdf,application/pdf'
    : '.xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12'

function handle(files: File[]) {
  if (files.length) emit('files', props.multiple ? files : files.slice(0, 1))
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  handle(Array.from(input.files ?? []))
  input.value = ''
}

function onDrop(e: DragEvent) {
  dragging.value = false
  handle(Array.from(e.dataTransfer?.files ?? []))
}
</script>

<template>
  <div
    class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition"
    :class="
      dragging
        ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
        : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
    "
    @click="!disabled && inputRef?.click()"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent.stop="onDrop"
  >
    <FileText v-if="kind === 'pdf'" :size="36" class="text-gray-500 dark:text-gray-400" />
    <FileSpreadsheet v-else :size="36" class="text-gray-500 dark:text-gray-400" />
    <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
      {{ kind === 'pdf' ? t('doc.dropPdf') : t('doc.dropExcel')
      }}<span class="text-indigo-600 dark:text-indigo-400">{{ t('dropzone.click') }}</span>
    </p>
    <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
      {{ hint }}
    </p>
    <input
      ref="inputRef"
      type="file"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      class="hidden"
      @change="onPick"
    />
  </div>
</template>
