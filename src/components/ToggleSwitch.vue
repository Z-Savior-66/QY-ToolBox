<script setup lang="ts">
defineProps<{
  modelValue: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="tap-target-sm relative inline-flex h-4.5 w-7 shrink-0 items-center rounded-full transition-colors disabled:opacity-50"
    :class="modelValue ? 'bg-indigo-600' : 'bg-gray-300 dark:bg-gray-600'"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span
      class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform"
      :class="modelValue ? 'translate-x-[12px]' : 'translate-x-0.5'"
    />
  </button>
</template>
