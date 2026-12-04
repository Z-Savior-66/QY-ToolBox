<script setup lang="ts">
import { computed } from 'vue'
import { Download, LoaderCircle, Trash2 } from 'lucide-vue-next'
import type { ImageTask } from '@/types'
import { compressionRatio, formatBytes, formatToExt, formatToLabel } from '@/utils/format'
import type { ProcessSettings } from '@/types'

const props = defineProps<{
  task: ImageTask
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'remove', id: string): void
  (e: 'retry', id: string): void
  (e: 'download', task: ImageTask): void
  (e: 'preview', task: ImageTask): void
}>()

const statusText = computed(() => {
  switch (props.task.status) {
    case 'pending':
      return '待处理'
    case 'processing':
      return '处理中…'
    case 'done':
      return '已完成'
    case 'error':
      return '失败'
  }
})

const statusColor = computed(() => {
  switch (props.task.status) {
    case 'pending':
      return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
    case 'processing':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
    case 'done':
      return 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300'
    case 'error':
      return 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
  }
})

const ratio = computed(() => {
  if (props.task.status !== 'done' || !props.task.resultBlob) return null
  return compressionRatio(props.task.file.size, props.task.resultBlob.size)
})

const downloadName = computed(() => {
  const ext = formatToExt(props.settings.format)
  return `${props.task.baseName}.${ext}`
})

const resultFormatLabel = computed(() => formatToLabel(props.settings.format))
</script>

<template>
  <div
    class="flex gap-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
  >
    <!-- 缩略图（点击预览） -->
    <div
      class="relative h-24 w-24 flex-shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800"
      :title="task.status === 'done' ? '预览处理后图片' : '预览原图'"
      @click="emit('preview', task)"
    >
      <img
        :src="task.resultUrl ?? task.sourceUrl"
        :alt="task.file.name"
        class="h-full w-full object-cover transition hover:scale-105"
      />
      <div
        v-if="task.status === 'processing'"
        class="absolute inset-0 flex items-center justify-center bg-black/40"
      >
        <LoaderCircle :size="24" class="animate-spin text-white" />
      </div>
    </div>

    <!-- 信息 -->
    <div class="relative flex min-w-0 flex-1 flex-col">
      <!-- 状态徽记：右上角 -->
      <span
        class="absolute right-0 top-0 inline-flex w-16 items-center justify-center rounded-full px-2 py-0.5 text-xs font-medium"
        :class="statusColor"
      >
        {{ statusText }}
      </span>

      <!-- 名称+大小 -->
      <div>
        <p class="truncate pr-20 text-sm font-medium text-gray-900 dark:text-gray-100" :title="task.file.name">
          {{ task.file.name }}
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          <span v-if="task.sourceWidth">
            {{ task.sourceWidth }}×{{ task.sourceHeight }} ·
          </span>
          {{ formatBytes(task.file.size) }}
          <template v-if="task.status === 'done' && task.resultBlob">
            <span class="mx-1.5">→</span>
            <span class="text-gray-700 dark:text-gray-200">
              {{ task.resultWidth }}×{{ task.resultHeight }} ·
              {{ formatBytes(task.resultBlob.size) }}
            </span>
            <span
              v-if="ratio !== null"
              class="ml-1.5 font-medium"
              :class="ratio >= 0 ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'"
            >
              {{ ratio >= 0 ? '-' : '+' }}{{ Math.abs(ratio).toFixed(1) }}%
            </span>
          </template>
        </p>
        <p v-if="task.status === 'error'" class="mt-1 text-xs text-red-600 dark:text-red-400">
          {{ task.error }}
        </p>
      </div>

      <!-- 操作 -->
      <div class="mt-auto flex flex-wrap items-center gap-2">
        <button
          v-if="task.status === 'done'"
          type="button"
          class="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          :disabled="disabled"
          @click="emit('download', task)"
        >
          <Download :size="14" :stroke-width="2" />
          下载 {{ resultFormatLabel }}
        </button>
        <button
          v-if="task.status === 'error' || task.status === 'done'"
          type="button"
          class="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          :disabled="disabled"
          @click="emit('retry', task.id)"
        >
          {{ task.status === 'error' ? '重试' : '重新处理' }}
        </button>
        <div class="ml-auto flex items-center gap-2">
          <span v-if="task.status === 'done'" class="text-xs text-gray-400 dark:text-gray-500">
            {{ downloadName }}
          </span>
          <button
            type="button"
            class="inline-flex w-16 items-center justify-center gap-1 rounded-md border border-transparent py-1 text-xs font-medium text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            :disabled="disabled || task.status === 'processing'"
            @click="emit('remove', task.id)"
          >
            <Trash2 :size="14" />
            删除
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
