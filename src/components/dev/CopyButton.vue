<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { copyText } from '@/utils/devTools'

const props = withDefaults(defineProps<{ value: string; label?: string }>(), { label: '' })
const { t } = useI18n()
const copied = ref(false)
let timer: number | undefined

async function copy() {
  if (await copyText(props.value)) {
    copied.value = true
    if (timer) window.clearTimeout(timer)
    timer = window.setTimeout(() => (copied.value = false), 1500)
  }
}

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
})
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
    :aria-label="t('dev.copy')"
    :title="copied ? t('dev.copied') : t('dev.copy')"
    @click="copy"
  >
    <Check v-if="copied" :size="14" class="text-green-600 dark:text-green-400" />
    <Copy v-else :size="14" />
    <span v-if="label">{{ copied ? t('dev.copied') : label }}</span>
  </button>
</template>
