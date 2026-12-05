<script setup lang="ts">
import { useI18n } from '@/composables/useI18n'

const { t } = useI18n()
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('grid.title') }}
    </h2>
    <div class="flex flex-wrap items-center gap-6">
      <div class="grid w-fit grid-cols-3 gap-1">
        <span
          v-for="i in 9"
          :key="i"
          class="flex h-7 w-7 items-center justify-center rounded border border-gray-300 bg-gray-100 text-[10px] text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
        >
          {{ i }}
        </span>
      </div>
      <p
        class="max-w-xl text-sm leading-relaxed whitespace-pre-line text-gray-500 dark:text-gray-400"
      >
        {{ t('grid.note') }}
      </p>
    </div>
  </section>
</template>
