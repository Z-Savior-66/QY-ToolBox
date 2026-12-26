<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CalendarClock } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { analyzeCron } from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'
const { t, locale } = useI18n()

const expression = ref('0 9 * * 1-5')
const description = ref('')
const nextRuns = ref<string[]>([])
const errorText = ref('')

let timer: number | undefined
let token = 0

async function analyze() {
  const current = ++token
  const value = expression.value.trim()
  if (!value) {
    description.value = ''
    nextRuns.value = []
    errorText.value = ''
    return
  }
  try {
    const result = await analyzeCron(value, locale.value)
    if (current !== token) return
    description.value = result.description
    nextRuns.value = result.nextRuns
    errorText.value = ''
  } catch {
    if (current !== token) return
    description.value = ''
    nextRuns.value = []
    errorText.value = t('dev.invalidCron')
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => void analyze(), 250)
}

watch([expression, locale], schedule)

onMounted(() => {
  void analyze()
})

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  token++
})
</script>

<template>
  <div class="space-y-4">
    <label class="block">
      <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('dev.cronExpr') }}
      </span>
      <input
        v-model="expression"
        type="text"
        spellcheck="false"
        class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      />
      <span class="mt-1 block text-xs text-gray-500 dark:text-gray-400">
        {{ t('dev.cronHint') }}
      </span>
    </label>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <div
      v-if="description"
      class="flex items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-gray-800/50"
    >
      <CalendarClock :size="18" class="mt-0.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
      <p class="text-sm font-medium text-gray-800 dark:text-gray-200">{{ description }}</p>
    </div>

    <div v-if="nextRuns.length">
      <p class="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('dev.nextRuns') }}
      </p>
      <ol class="space-y-1 text-sm text-gray-600 tabular-nums dark:text-gray-300">
        <li
          v-for="(run, index) in nextRuns"
          :key="run"
          class="flex items-baseline gap-3 rounded-md border border-gray-200 px-3 py-1.5 dark:border-gray-800"
        >
          <span class="w-4 shrink-0 text-xs text-gray-400 dark:text-gray-500">{{ index + 1 }}</span>
          <span>{{ run }}</span>
        </li>
      </ol>
    </div>
  </div>
</template>
