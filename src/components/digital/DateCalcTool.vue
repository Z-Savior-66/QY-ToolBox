<script setup lang="ts">
import { computed, ref } from 'vue'
import { Calendar } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  addToDate,
  diffDates,
  formatDateValue,
  formatWeekday,
  parseDateValue,
  todayDateValue,
} from '@/utils/digital/dateCalc'

const { t, locale } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type DateCalcMode = 'diff' | 'add'

const mode = ref<DateCalcMode>('diff')
const start = ref(todayDateValue())
const end = ref(todayDateValue())
const baseDate = ref(todayDateValue())
const direction = ref<'after' | 'before'>('after')
const years = ref(0)
const months = ref(0)
const weeks = ref(0)
const days = ref(30)

const modeOptions = computed(() => [
  { value: 'diff' as const, label: t('digital.dateCalc.modeDiff') },
  { value: 'add' as const, label: t('digital.dateCalc.modeAdd') },
])

const directionOptions = computed(() => [
  { value: 'after' as const, label: t('digital.dateCalc.after') },
  { value: 'before' as const, label: t('digital.dateCalc.before') },
])

const diff = computed(() => diffDates(start.value, end.value))

const diffSummary = computed(() => {
  const value = diff.value
  if (!value) return ''
  return t('digital.dateCalc.summaryValue', {
    y: value.years,
    m: value.months,
    d: value.days,
  })
})

const resultDate = computed(() =>
  addToDate(
    baseDate.value,
    {
      years: Number(years.value) || 0,
      months: Number(months.value) || 0,
      weeks: Number(weeks.value) || 0,
      days: Number(days.value) || 0,
    },
    direction.value === 'after' ? 1 : -1,
  ),
)

const resultDateText = computed(() => (resultDate.value ? formatDateValue(resultDate.value) : ''))

const resultWeekday = computed(() =>
  resultDate.value ? formatWeekday(resultDate.value, locale.value) : '',
)

async function copyResultDate() {
  if (resultDateText.value) await copy('result-date', resultDateText.value)
}

async function copySummary() {
  if (diffSummary.value) await copy('summary', diffSummary.value)
}

// 供模板使用的校验结果，避免在模板中重复调用解析函数
const startValid = computed(() => Boolean(parseDateValue(start.value)))
const endValid = computed(() => Boolean(parseDateValue(end.value)))
const baseValid = computed(() => Boolean(parseDateValue(baseDate.value)))
const diffValid = computed(() => startValid.value && endValid.value)
const addValid = computed(() => baseValid.value)
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="max-w-md">
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('digital.dateCalc.mode') }}
        </p>
        <SegmentedControl v-model="mode" :options="modeOptions" />
      </div>

      <template v-if="mode === 'diff'">
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.start') }}
            </span>
            <input
              v-model="start"
              type="date"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:[color-scheme:dark]"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.end') }}
            </span>
            <input
              v-model="end"
              type="date"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:[color-scheme:dark]"
            />
          </label>
        </div>
        <p v-if="!diffValid" class="mt-3 text-sm text-red-700 dark:text-red-400">
          {{ t('digital.dateCalc.invalid') }}
        </p>
      </template>

      <template v-else>
        <div class="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.baseDate') }}
            </span>
            <input
              v-model="baseDate"
              type="date"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:[color-scheme:dark]"
            />
          </label>
          <div>
            <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.direction') }}
            </p>
            <SegmentedControl v-model="direction" :options="directionOptions" />
          </div>
        </div>

        <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.years') }}
            </span>
            <input
              v-model.number="years"
              type="number"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.months') }}
            </span>
            <input
              v-model.number="months"
              type="number"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.weekUnits') }}
            </span>
            <input
              v-model.number="weeks"
              type="number"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.dateCalc.dayUnits') }}
            </span>
            <input
              v-model.number="days"
              type="number"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
        </div>
        <p v-if="!addValid" class="mt-3 text-sm text-red-700 dark:text-red-400">
          {{ t('digital.dateCalc.invalid') }}
        </p>
      </template>
    </section>

    <section
      v-if="mode === 'diff' && diff"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <Calendar :size="14" />
            {{ t('digital.dateCalc.summary') }}
          </p>
          <p class="mt-1 text-2xl font-semibold text-gray-900 dark:text-gray-100">
            {{ diffSummary }}
          </p>
        </div>
        <CopyButton :active="copiedKey === 'summary'" @copy="copySummary" />
      </div>

      <p v-if="diff.reversed" class="mt-2 text-xs text-amber-700 dark:text-amber-400">
        {{ t('digital.dateCalc.reversed') }}
      </p>

      <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div class="rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.dateCalc.totalDays') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold text-gray-900 dark:text-gray-100">
            {{ t('digital.dateCalc.daysValue', { n: diff.totalDays }) }}
          </p>
        </div>
        <div class="rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.dateCalc.weeks') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold text-gray-900 dark:text-gray-100">
            {{ t('digital.dateCalc.weeksValue', { n: diff.weeks }) }}
          </p>
        </div>
        <div class="rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.dateCalc.workdays') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold text-gray-900 dark:text-gray-100">
            {{ t('digital.dateCalc.daysValue', { n: diff.workdays }) }}
          </p>
          <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            {{ t('digital.dateCalc.workdaysHint') }}
          </p>
        </div>
      </div>
    </section>

    <section
      v-else-if="mode === 'add' && resultDate"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.dateCalc.resultDate') }}
          </p>
          <p class="mt-1 flex flex-wrap items-baseline gap-2">
            <span class="font-mono text-2xl font-semibold text-gray-900 dark:text-gray-100">
              {{ resultDateText }}
            </span>
            <span class="text-sm text-gray-500 dark:text-gray-400">{{ resultWeekday }}</span>
          </p>
        </div>
        <CopyButton :active="copiedKey === 'result-date'" @copy="copyResultDate" />
      </div>
    </section>
  </div>
</template>
