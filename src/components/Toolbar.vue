<script setup lang="ts">
import { computed } from 'vue'
import { Download, LoaderCircle } from 'lucide-vue-next'
import type { QueueStats } from '@/types'
import { compressionRatio, formatBytes } from '@/utils/format'

const props = defineProps<{
  stats: QueueStats
  isRunning: boolean
}>()

const emit = defineEmits<{
  (e: 'processAll'): void
  (e: 'reprocessAll'): void
  (e: 'clear'): void
  (e: 'downloadAll'): void
}>()

const totalRatio = computed(() => {
  if (props.stats.done === 0 || props.stats.sourceBytes === 0) return null
  return compressionRatio(props.stats.sourceBytes, props.stats.resultBytes)
})

const hasDoneTasks = computed(() => props.stats.done > 0)
const hasPendingWork = computed(() => props.stats.pending > 0 || props.stats.error > 0)
const hasTasks = computed(() => props.stats.total > 0)
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900"
  >
    <!-- 统计 -->
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
      <span>
        共 <span class="font-medium text-gray-900 dark:text-gray-100">{{ stats.total }}</span> 张
      </span>
      <span v-if="stats.done > 0">
        已完成 <span class="font-medium text-green-600 dark:text-green-400">{{ stats.done }}</span>
      </span>
      <span v-if="stats.pending > 0">
        待处理 <span class="font-medium">{{ stats.pending }}</span>
      </span>
      <span v-if="stats.error > 0">
        失败 <span class="font-medium text-red-600 dark:text-red-400">{{ stats.error }}</span>
      </span>
      <span v-if="stats.done > 0" class="text-xs">
        {{ formatBytes(stats.sourceBytes) }} → {{ formatBytes(stats.resultBytes) }}
        <span
          v-if="totalRatio !== null"
          class="ml-1 font-medium"
          :class="totalRatio >= 0 ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'"
        >
          ({{ totalRatio >= 0 ? '-' : '+' }}{{ Math.abs(totalRatio).toFixed(1) }}%)
        </span>
      </span>
    </div>

    <!-- 操作按钮 -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        v-if="hasPendingWork"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        :disabled="isRunning || !hasTasks"
        @click="emit('processAll')"
      >
        <LoaderCircle v-if="isRunning" :size="16" class="animate-spin" />
        {{ isRunning ? '处理中…' : '开始处理' }}
      </button>

      <button
        v-else-if="hasDoneTasks"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-blue-950/40"
        :disabled="isRunning"
        @click="emit('reprocessAll')"
      >
        重新处理全部
      </button>

      <button
        v-if="hasDoneTasks"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
        :disabled="isRunning"
        @click="emit('downloadAll')"
      >
        <Download :size="16" :stroke-width="2" />
        打包下载 ZIP
      </button>

      <button
        v-if="hasTasks"
        type="button"
        class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        :disabled="isRunning"
        @click="emit('clear')"
      >
        清空
      </button>
    </div>
  </div>
</template>
