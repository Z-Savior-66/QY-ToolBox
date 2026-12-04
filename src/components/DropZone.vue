<script setup lang="ts">
import { ref } from 'vue'
import { ImagePlus } from 'lucide-vue-next'

const emit = defineEmits<{
  (e: 'files', files: FileList): void
}>()

const isDragging = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

function onDragOver(e: DragEvent) {
  e.preventDefault()
  isDragging.value = true
}

function onDragLeave() {
  isDragging.value = false
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragging.value = false
  if (e.dataTransfer?.files?.length) {
    emit('files', e.dataTransfer.files)
  }
}

function onPick(e: Event) {
  const target = e.target as HTMLInputElement
  if (target.files?.length) {
    emit('files', target.files)
    target.value = '' // 允许重复选同一文件
  }
}

function openPicker() {
  inputRef.value?.click()
}
</script>

<template>
  <div
    class="relative flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition"
    :class="[
      isDragging
        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
        : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600',
    ]"
    @click="openPicker"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop.stop="onDrop"
  >
    <ImagePlus :size="48" class="mb-3 text-gray-400" />
    <p class="text-sm font-medium text-gray-700 dark:text-gray-200">
      拖拽图片导入，或<span class="text-blue-600 dark:text-blue-400">点击选择</span>
    </p>
    <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
      支持 JPG / PNG / WebP / GIF / BMP / AVIF / HEIC，可多选
    </p>
    <input
      ref="inputRef"
      type="file"
      accept="image/*,.heic,.heif"
      multiple
      class="hidden"
      @change="onPick"
    />
  </div>
</template>
