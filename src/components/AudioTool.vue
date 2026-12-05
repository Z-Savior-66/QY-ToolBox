<script setup lang="ts">
import { useI18n } from '@/composables/useI18n'
import { AUDIO_FEATURES } from '@/utils/audioFeatures'

const props = defineProps<{
  /** 当前选中的音频处理项 */
  selectedKey?: string
}>()

const { t } = useI18n()

/** 已实现的能力不再显示在「即将上线」列表中 */
const UPCOMING = AUDIO_FEATURES.filter(
  (feature) => !['format', 'trim', 'merge', 'volume'].includes(feature.key),
)
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex flex-wrap items-baseline gap-2">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('audio.title') }}
      </h2>
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('audio.note') }}</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="feature in UPCOMING"
        :key="feature.key"
        class="rounded-lg border p-4 transition-colors"
        :class="
          feature.key === props.selectedKey
            ? 'border-blue-500 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30'
            : 'border-gray-200 dark:border-gray-800'
        "
      >
        <div class="flex items-center gap-2">
          <component
            :is="feature.icon"
            :size="18"
            class="shrink-0 text-indigo-500 dark:text-indigo-400"
          />
          <span class="text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ t(feature.labelKey) }}
          </span>
          <span
            class="ml-auto shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-400"
          >
            {{ t('audio.soon') }}
          </span>
        </div>
        <p class="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          {{ t(feature.descKey) }}
        </p>
      </div>
    </div>
  </section>
</template>
