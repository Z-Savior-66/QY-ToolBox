<script setup lang="ts">
import { computed } from 'vue'
import { Download, LoaderCircle } from 'lucide-vue-next'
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
    <!-- 缩略图 -->
    <div class="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800">
      <img
        :src="task.resultUrl ?? task.sourceUrl"
        :alt="task.file.name"
        class="h-full w-full object-cover"
      />
      <div
        v-if="task.status === 'processing'"
        class="absolute inset-0 flex items-center justify-center bg-black/40"
      >
        <LoaderCircle :size="24" class="animate-spin text-white" />
      </div>
    </div>

    <!-- 信息 -->
    <div class="flex min-w-0 flex-1 flex-col justify-between">
      <div>
        <div class="flex items-center gap-2">
          <p class="truncate text-sm font-medium text-gray-900 dark:text-gray-100" :title="task.file.name">
            {{ task.file.name }}
          </p>
          <span
            class="inline-flex flex-shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="statusColor"
          >
            {{ statusText }}
          </span>
        </div>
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
      <div class="mt-2 flex flex-wrap items-center gap-2">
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
        <button
          type="button"
          class="rounded-md border border-transparent px-2.5 py-1 text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          :disabled="disabled || task.status === 'processing'"
          @click="emit('remove', task.id)"
        >
          删除
        </button>
        <span v-if="task.status === 'done'" class="ml-auto text-xs text-gray-400 dark:text-gray-500">
          {{ downloadName }}
        </span>
      </div>
    </div>
  </div>
</template>
