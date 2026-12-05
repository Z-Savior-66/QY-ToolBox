<script setup lang="ts">
import { ref } from 'vue'
import { AudioLines } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

defineProps<{
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'file', file: File): void
}>()

const { t } = useI18n()
const fileRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('file', file)
  input.value = ''
}

function onDrop(e: DragEvent) {
  dragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) emit('file', file)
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
    @click="!disabled && fileRef?.click()"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent="onDrop"
  >
    <AudioLines :size="36" class="text-gray-400 dark:text-gray-500" />
    <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
      {{ t('audio.upload') }}
    </p>
    <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('audio.uploadHint') }}</p>
    <input
      ref="fileRef"
      type="file"
      accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm,.opus"
      class="hidden"
      @change="onPick"
    />
  </div>
</template>
