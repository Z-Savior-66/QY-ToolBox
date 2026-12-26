<script setup lang="ts">
import { computed } from 'vue'
import { Download, LoaderCircle } from 'lucide-vue-next'
import type { QueueStats } from '@/types'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import type { HandoffInit, HandoffMeta } from '@/composables/useToolHandoff'

const { t } = useI18n()

const props = defineProps<{
  stats: QueueStats
  isRunning: boolean
  isZipping?: boolean
  /** 批量产物的流转配置；meta 为空时不显示「发送到…」 */
  handoff?: {
    source: string
    meta: HandoffMeta | null
    build: () => HandoffInit | Promise<HandoffInit>
  } | null
}>()

const emit = defineEmits<{
  (e: 'processAll'): void
  (e: 'reprocessAll'): void
  (e: 'clear'): void
  (e: 'downloadAll'): void
  (e: 'cancel'): void
}>()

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
      <span class="font-medium text-gray-900 dark:text-gray-100">
        {{ t('toolbar.total', { n: stats.total }) }}
      </span>
      <span v-if="stats.done > 0" class="font-medium text-green-700 dark:text-green-400">
        {{ t('toolbar.done', { n: stats.done }) }}
      </span>
      <span v-if="stats.pending > 0" class="font-medium">
        {{ t('toolbar.pending', { n: stats.pending }) }}
      </span>
      <span v-if="stats.error > 0" class="font-medium text-red-700 dark:text-red-400">
        {{ t('toolbar.error', { n: stats.error }) }}
      </span>
    </div>

    <!-- 操作按钮 -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        v-if="hasTasks"
        type="button"
        class="clear-btn"
        :disabled="isRunning"
        @click="emit('clear')"
      >
        {{ t('toolbar.clear') }}
      </button>

      <HandoffMenu
        v-if="handoff && handoff.meta"
        :source="handoff.source"
        :meta="handoff.meta"
        :build="handoff.build"
      />

      <button
        v-if="hasDoneTasks"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
        :disabled="isRunning || isZipping"
        @click="emit('downloadAll')"
      >
        <LoaderCircle v-if="isZipping" :size="16" class="animate-spin" />
        <Download v-else :size="16" :stroke-width="2" />
        {{ isZipping ? t('toolbar.zipping') : t('toolbar.download') }}
      </button>

      <button
        v-if="hasPendingWork"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        :disabled="isRunning || !hasTasks"
        @click="emit('processAll')"
      >
        <LoaderCircle v-if="isRunning" :size="16" class="animate-spin" />
        {{ isRunning ? t('toolbar.processing') : t('toolbar.start') }}
      </button>

      <button
        v-if="isRunning"
        type="button"
        class="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-gray-800 dark:text-red-400 dark:hover:bg-red-950/40"
        @click="emit('cancel')"
      >
        {{ t('toolbar.cancel') }}
      </button>

      <button
        v-else-if="hasDoneTasks"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-indigo-300 bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-800 dark:bg-gray-800 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
        :disabled="isRunning"
        @click="emit('reprocessAll')"
      >
        {{ t('toolbar.reprocess') }}
      </button>
    </div>
  </div>
</template>
