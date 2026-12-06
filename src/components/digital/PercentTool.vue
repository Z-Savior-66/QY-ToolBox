<script setup lang="ts">
import { computed, ref } from 'vue'
import { Divide, Percent, SlidersHorizontal, TrendingUp } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  adjustByPercent,
  formatNumber,
  percentChange,
  percentOf,
  percentRatio,
} from '@/utils/digital/percent'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const percent1 = ref(15)
const value1 = ref(200)

const part2 = ref(30)
const total2 = ref(200)

const from3 = ref(100)
const to3 = ref(120)

const value4 = ref(100)
const percent4 = ref(10)
const direction4 = ref<'increase' | 'decrease'>('increase')

const directionOptions = computed(() => [
  { value: 'increase' as const, label: t('digital.percent.increase') },
  { value: 'decrease' as const, label: t('digital.percent.decrease') },
])

const result1 = computed(() =>
  formatNumber(percentOf(Number(percent1.value), Number(value1.value))),
)

const ratio = computed(() => percentRatio(Number(part2.value), Number(total2.value)))
const result2 = computed(() => (ratio.value === null ? '' : `${formatNumber(ratio.value)}%`))

const change = computed(() => percentChange(Number(from3.value), Number(to3.value)))
const result3 = computed(() => {
  if (change.value === null) return ''
  const magnitude = formatNumber(Math.abs(change.value))
  return change.value >= 0
    ? t('digital.percent.increaseValue', { v: magnitude })
    : t('digital.percent.decreaseValue', { v: magnitude })
})

const result4 = computed(() => {
  const percent = Number(percent4.value) * (direction4.value === 'decrease' ? -1 : 1)
  return formatNumber(adjustByPercent(Number(value4.value), percent))
})
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <Percent :size="17" />
        {{ t('digital.percent.mode1') }}
      </h3>
      <div class="mt-3 grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.percent') }}
          </span>
          <input
            v-model.number="percent1"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.value') }}
          </span>
          <input
            v-model.number="value1"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>
      <div
        class="mt-4 flex items-center gap-3 rounded-md bg-indigo-50 px-3 py-2.5 dark:bg-indigo-950/40"
      >
        <div class="min-w-0 flex-1">
          <p class="text-xs text-indigo-700/80 dark:text-indigo-300">
            {{ t('digital.percent.result') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold break-all text-indigo-900 dark:text-indigo-200">
            {{ result1 }}
          </p>
        </div>
        <CopyButton :active="copiedKey === 'mode-1'" @copy="copy('mode-1', result1)" />
      </div>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <Divide :size="17" />
        {{ t('digital.percent.mode2') }}
      </h3>
      <div class="mt-3 grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.part') }}
          </span>
          <input
            v-model.number="part2"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.whole') }}
          </span>
          <input
            v-model.number="total2"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>
      <div
        class="mt-4 flex items-center gap-3 rounded-md bg-indigo-50 px-3 py-2.5 dark:bg-indigo-950/40"
      >
        <div class="min-w-0 flex-1">
          <p class="text-xs text-indigo-700/80 dark:text-indigo-300">
            {{ t('digital.percent.result') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold break-all text-indigo-900 dark:text-indigo-200">
            {{ result2 || '—' }}
          </p>
          <p v-if="ratio === null" class="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
            {{ t('digital.percent.notAvailable') }}
          </p>
        </div>
        <CopyButton
          :active="copiedKey === 'mode-2'"
          :disabled="!result2"
          @copy="copy('mode-2', result2)"
        />
      </div>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <TrendingUp :size="17" />
        {{ t('digital.percent.mode3') }}
      </h3>
      <div class="mt-3 grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.from') }}
          </span>
          <input
            v-model.number="from3"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.to') }}
          </span>
          <input
            v-model.number="to3"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>
      <div
        class="mt-4 flex items-center gap-3 rounded-md bg-indigo-50 px-3 py-2.5 dark:bg-indigo-950/40"
      >
        <div class="min-w-0 flex-1">
          <p class="text-xs text-indigo-700/80 dark:text-indigo-300">
            {{ t('digital.percent.result') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold break-all text-indigo-900 dark:text-indigo-200">
            {{ result3 || '—' }}
          </p>
          <p v-if="change === null" class="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
            {{ t('digital.percent.notAvailable') }}
          </p>
        </div>
        <CopyButton
          :active="copiedKey === 'mode-3'"
          :disabled="!result3"
          @copy="copy('mode-3', result3)"
        />
      </div>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <SlidersHorizontal :size="17" />
        {{ t('digital.percent.mode4') }}
      </h3>
      <div class="mt-3 grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.value') }}
          </span>
          <input
            v-model.number="value4"
            type="number"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.percent.percent') }}
          </span>
          <input
            v-model.number="percent4"
            type="number"
            min="0"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>
      <div class="mt-3">
        <SegmentedControl v-model="direction4" :options="directionOptions" />
      </div>
      <div
        class="mt-4 flex items-center gap-3 rounded-md bg-indigo-50 px-3 py-2.5 dark:bg-indigo-950/40"
      >
        <div class="min-w-0 flex-1">
          <p class="text-xs text-indigo-700/80 dark:text-indigo-300">
            {{ t('digital.percent.result') }}
          </p>
          <p class="mt-0.5 text-xl font-semibold break-all text-indigo-900 dark:text-indigo-200">
            {{ result4 }}
          </p>
        </div>
        <CopyButton :active="copiedKey === 'mode-4'" @copy="copy('mode-4', result4)" />
      </div>
    </section>

    <p class="text-xs text-gray-500 lg:col-span-2 dark:text-gray-400">
      {{ t('digital.percent.hint') }}
    </p>
  </div>
</template>
