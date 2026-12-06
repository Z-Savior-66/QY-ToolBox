<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

defineProps<{
  active: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'copy'): void
}>()

const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    class="tap-target-sm relative shrink-0 rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
    :aria-label="t('digital.common.copy')"
    @click="emit('copy')"
  >
    <Check v-if="active" :size="15" class="text-green-700 dark:text-green-400" />
    <Copy v-else :size="15" />
  </button>
</template>
