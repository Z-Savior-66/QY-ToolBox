<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, Dices, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import { generateRandomValues, type RandomError } from '@/utils/digital/random'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type RandomMode = 'integer' | 'decimal'
type SortMode = 'none' | 'asc' | 'desc'
type SeparatorMode = 'space' | 'comma' | 'newline' | 'none'

const mode = ref<RandomMode>('integer')
const min = ref(1)
const max = ref(100)
const count = ref(10)
const decimals = ref(2)
const unique = ref(false)
const sortMode = ref<SortMode>('none')
const separator = ref<SeparatorMode>('space')
const values = ref<number[]>([])
const error = ref<RandomError | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const modeOptions = computed(() => [
  { value: 'integer' as const, label: t('digital.random.integer') },
  { value: 'decimal' as const, label: t('digital.random.decimal') },
])

const sortOptions = computed(() => [
  { value: 'none' as const, label: t('digital.random.sortNone') },
  { value: 'asc' as const, label: t('digital.random.sortAsc') },
  { value: 'desc' as const, label: t('digital.random.sortDesc') },
])

const separatorOptions = computed(() => [
  { value: 'space', label: t('digital.random.sepSpace') },
  { value: 'comma', label: t('digital.random.sepComma') },
  { value: 'newline', label: t('digital.random.sepNewline') },
  { value: 'none', label: t('digital.random.sepNone') },
])

const separatorChar = computed(() => {
  switch (separator.value) {
    case 'comma':
      return ', '
    case 'newline':
      return '\n'
    case 'none':
      return ''
    default:
      return ' '
  }
})

const formattedValues = computed(() =>
  values.value.map((value) =>
    mode.value === 'integer' ? String(value) : value.toFixed(decimals.value),
  ),
)

const resultText = computed(() => formattedValues.value.join(separatorChar.value))

const errorText = computed(() => {
  switch (error.value) {
    case 'invalidRange':
      return t('digital.random.invalidRange')
    case 'uniqueExceedsRange':
      return t('digital.random.uniqueExceeds')
    case 'rangeTooLarge':
      return t('digital.random.rangeTooLarge')
    default:
      return ''
  }
})

function generate() {
  const response = generateRandomValues({
    min: Number(min.value),
    max: Number(max.value),
    count: Number(count.value),
    unique: unique.value && mode.value === 'integer',
    integer: mode.value === 'integer',
    decimals: Number(decimals.value),
  })
  error.value = response.error ?? null
  const next = [...response.values]
  if (sortMode.value === 'asc') next.sort((a, b) => a - b)
  else if (sortMode.value === 'desc') next.sort((a, b) => b - a)
  values.value = next
}

function scheduleGenerate() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(generate, 150)
}

function copyAll() {
  if (resultText.value) void copy('all', resultText.value)
}

watch([mode, min, max, count, decimals, unique, sortMode], scheduleGenerate)

onMounted(generate)

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
    <section
      class="space-y-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div>
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('digital.random.mode') }}
        </p>
        <SegmentedControl v-model="mode" :options="modeOptions" />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.random.min') }}
          </span>
          <input
            v-model.number="min"
            type="number"
            :step="mode === 'integer' ? 1 : 'any'"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.random.max') }}
          </span>
          <input
            v-model.number="max"
            type="number"
            :step="mode === 'integer' ? 1 : 'any'"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.random.count') }}
          </span>
          <input
            v-model.number="count"
            type="number"
            min="1"
            max="1000"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label v-if="mode === 'decimal'" class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.random.decimals') }}
          </span>
          <input
            v-model.number="decimals"
            type="number"
            min="0"
            max="10"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>

      <label
        class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300"
      >
        <span>{{ t('digital.random.unique') }}</span>
        <ToggleSwitch v-model="unique" :disabled="mode === 'decimal'" />
      </label>

      <div>
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('digital.random.sort') }}
        </p>
        <SegmentedControl v-model="sortMode" :options="sortOptions" />
      </div>

      <label class="block">
        <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('digital.random.separator') }}
        </span>
        <SelectField v-model="separator" :options="separatorOptions" />
      </label>

      <p class="flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400">
        <ShieldCheck :size="14" class="mt-0.5 shrink-0" />
        {{ t('digital.random.hint') }}
      </p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Dices :size="17" />
          {{ t('digital.random.result') }}
        </h3>
        <span
          v-if="values.length"
          class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          {{ values.length }}
        </span>
      </div>

      <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div
        v-else-if="values.length"
        class="scrollbar-none min-h-[220px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="font-mono text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 dark:text-gray-200"
          >{{ resultText }}</pre>
      </div>
      <div
        v-else
        class="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Dices :size="30" />
        <p class="text-sm">{{ t('digital.random.empty') }}</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="generate"
        >
          <RefreshCw :size="14" />
          {{ t('digital.common.generate') }}
        </button>
        <button
          type="button"
          :disabled="!values.length"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="copyAll"
        >
          <Check v-if="copiedKey === 'all'" :size="14" />
          <Dices v-else :size="14" />
          {{ copiedKey === 'all' ? t('digital.common.copied') : t('digital.random.copyAll') }}
        </button>
      </div>
    </section>
  </div>
</template>
