<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Delete, History, RotateCcw } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import {
  CalcError,
  evaluateExpression,
  formatCalcValue,
  type AngleUnit,
} from '@/utils/digital/calculator'

const { t } = useI18n()

interface HistoryItem {
  expression: string
  result: string
}

const HISTORY_KEY = 'qingyan:calc-history'

const expression = ref('')
const angle = ref<AngleUnit>('deg')
const justEvaluated = ref(false)
const attempted = ref(false)
const history = ref<HistoryItem[]>(loadHistory())

const angleOptions = computed(() => [
  { value: 'deg' as const, label: t('digital.calc.angleDeg') },
  { value: 'rad' as const, label: t('digital.calc.angleRad') },
])

const evaluation = computed<{ text: string; error: 'invalid' | 'divideByZero' | '' }>(() => {
  if (!expression.value.trim()) return { text: '', error: '' }
  try {
    return { text: formatCalcValue(evaluateExpression(expression.value, angle.value)), error: '' }
  } catch (error) {
    return {
      text: '',
      error: error instanceof CalcError && error.code === 'divideByZero' ? 'divideByZero' : 'invalid',
    }
  }
})

const displayValue = computed(() => {
  if (evaluation.value.text) return evaluation.value.text
  if (!expression.value.trim()) return '0'
  return ''
})

const errorText = computed(() => {
  if (!attempted.value || !evaluation.value.error) return ''
  return evaluation.value.error === 'divideByZero'
    ? t('digital.calc.divideByZero')
    : t('digital.calc.invalid')
})

const functions = [
  { label: 'sin', token: 'sin(' },
  { label: 'cos', token: 'cos(' },
  { label: 'tan', token: 'tan(' },
  { label: 'ln', token: 'ln(' },
  { label: 'log', token: 'log(' },
  { label: '√', token: 'sqrt(' },
  { label: 'xʸ', token: '^' },
  { label: 'x!', token: '!' },
  { label: '(', token: '(' },
  { label: ')', token: ')' },
  { label: 'π', token: 'π' },
  { label: 'e', token: 'e' },
]

const keypad = [
  '7',
  '8',
  '9',
  '÷',
  '4',
  '5',
  '6',
  '×',
  '1',
  '2',
  '3',
  '−',
  '0',
  '.',
  '%',
  '+',
]

function loadHistory(): HistoryItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is HistoryItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as HistoryItem).expression === 'string' &&
          typeof (item as HistoryItem).result === 'string',
      )
      .slice(0, 60)
  } catch {
    return []
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
  } catch {
    // 隐私模式下写入失败时仅在内存中保留
  }
}

function append(token: string) {
  attempted.value = false
  if (justEvaluated.value) {
    if (/^[0-9.]/.test(token) || token === 'π' || token === 'e' || token.endsWith('(')) {
      expression.value = ''
    }
    justEvaluated.value = false
  }
  expression.value += token
}

function backspace() {
  attempted.value = false
  justEvaluated.value = false
  expression.value = expression.value.slice(0, -1)
}

function clearAll() {
  expression.value = ''
  attempted.value = false
  justEvaluated.value = false
}

function submit() {
  attempted.value = true
  if (!evaluation.value.text) return
  history.value = [
    { expression: expression.value, result: evaluation.value.text },
    ...history.value,
  ].slice(0, 60)
  saveHistory()
  expression.value = evaluation.value.text
  justEvaluated.value = true
}

function clearHistory() {
  history.value = []
  saveHistory()
}

function useHistory(item: HistoryItem) {
  expression.value = item.expression
  attempted.value = false
  justEvaluated.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
    return
  const key = event.key
  if (/^[0-9.]$/.test(key)) {
    append(key)
  } else if (key === '*' || key === '×') {
    append('×')
  } else if (key === '/') {
    append('÷')
  } else if (key === '-' || key === '+') {
    append(key)
  } else if ('^!%()'.includes(key)) {
    append(key)
  } else if (key === 'Enter' || key === '=') {
    submit()
  } else if (key === 'Backspace') {
    backspace()
  } else if (key === 'Escape') {
    clearAll()
  } else {
    return
  }
  event.preventDefault()
}

watch(angle, () => {
  attempted.value = false
})

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-start justify-between gap-3">
        <SegmentedControl v-model="angle" :options="angleOptions" :full-width="false" />
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            :aria-label="t('digital.calc.backspace')"
            :title="t('digital.calc.backspace')"
            @click="backspace"
          >
            <Delete :size="16" />
          </button>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            :aria-label="t('digital.calc.clear')"
            :title="t('digital.calc.clear')"
            @click="clearAll"
          >
            <RotateCcw :size="16" />
          </button>
        </div>
      </div>

      <div
        class="mt-4 min-h-[92px] rounded-lg bg-gray-50 px-4 py-3 text-right dark:bg-gray-800/60"
      >
        <div class="scrollbar-none overflow-x-auto">
          <p class="truncate font-mono text-sm text-gray-500 dark:text-gray-400">
            {{ expression || ' ' }}
          </p>
        </div>
        <div class="mt-1 flex items-baseline justify-end gap-2">
          <p
            v-if="errorText"
            class="text-sm text-red-700 dark:text-red-400"
          >
            {{ errorText }}
          </p>
          <p class="font-mono text-3xl font-semibold break-all text-gray-900 dark:text-gray-100">
            {{ displayValue || '—' }}
          </p>
          <CopyButton v-if="evaluation.text" :value="evaluation.text" />
        </div>
      </div>

      <div class="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
        <button
          v-for="item in functions"
          :key="item.label"
          type="button"
          class="rounded-md border border-gray-200 bg-gray-50 py-2 font-mono text-sm text-gray-700 transition hover:bg-gray-100 active:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="append(item.token)"
        >
          {{ item.label }}
        </button>
      </div>

      <div class="mt-3 grid grid-cols-4 gap-2">
        <button
          v-for="key in keypad"
          :key="key"
          type="button"
          class="rounded-md border border-gray-200 bg-white py-3 text-lg font-medium text-gray-800 transition hover:bg-gray-50 active:bg-gray-100 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-100 dark:hover:bg-gray-700"
          @click="append(key)"
        >
          {{ key }}
        </button>
      </div>
      <button
        type="button"
        class="mt-2 w-full rounded-md bg-indigo-600 py-3 text-lg font-semibold text-white transition hover:bg-indigo-700 active:bg-indigo-800"
        @click="submit"
      >
        =
      </button>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('digital.calc.hint') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 lg:self-start dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <History :size="17" />
          {{ t('digital.calc.history') }}
        </h3>
        <button
          v-if="history.length"
          type="button"
          class="text-xs text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          @click="clearHistory"
        >
          {{ t('digital.calc.clearHistory') }}
        </button>
      </div>

      <div
        v-if="history.length"
        class="scrollbar-thin mt-3 max-h-[430px] space-y-1 overflow-auto lg:max-h-[470px]"
      >
        <button
          v-for="(item, index) in history"
          :key="`${item.expression}-${index}`"
          type="button"
          class="block w-full rounded-md px-2 py-1.5 text-right transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
          :title="t('digital.calc.useResult')"
          @click="useHistory(item)"
        >
          <span class="block truncate font-mono text-xs text-gray-500 dark:text-gray-400">
            {{ item.expression }}
          </span>
          <span class="block truncate font-mono text-sm text-gray-900 dark:text-gray-100">
            = {{ item.result }}
          </span>
        </button>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[120px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <History :size="30" />
        <p class="text-sm">{{ t('digital.calc.emptyHistory') }}</p>
      </div>
    </section>
  </div>
</template>
