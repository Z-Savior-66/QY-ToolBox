<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon: Component
  title: string
}>()
</script>

<template>
  <div class="flex items-center gap-2.5">
    <span
      class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
    >
      <component :is="icon" :size="18" />
    </span>
    <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
      {{ title }}
    </h2>
  </div>
</template>
