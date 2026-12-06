<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Clock, RefreshCw } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  formatLocal,
  formatRelative,
  formatTimezoneOffset,
  formatUtc,
  formatWeekday,
  parseTimestampInput,
  type TimestampUnit,
} from '@/utils/digital/timestamp'

const { t, locale } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const unit = ref<TimestampUnit>('auto')
const input = ref(String(Math.floor(Date.now() / 1000)))
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const unitOptions = computed(() => [
  { value: 'auto', label: t('digital.timestamp.auto') },
  { value: 'seconds', label: t('digital.timestamp.seconds') },
  { value: 'milliseconds', label: t('digital.timestamp.milliseconds') },
])

const parsed = computed(() => parseTimestampInput(input.value, unit.value))
const invalid = computed(() => input.value.trim() !== '' && !parsed.value)
const currentSeconds = computed(() => Math.floor(now.value / 1000))

const rows = computed(() => {
  const value = parsed.value
  if (!value) return []
  return [
    { key: 'seconds', label: t('digital.timestamp.seconds'), value: String(value.seconds) },
    {
      key: 'milliseconds',
      label: t('digital.timestamp.milliseconds'),
      value: String(value.milliseconds),
    },
    { key: 'local', label: t('digital.timestamp.local'), value: formatLocal(value.date) },
    { key: 'utc', label: t('digital.timestamp.utc'), value: formatUtc(value.date) },
    { key: 'iso', label: t('digital.timestamp.iso'), value: value.date.toISOString() },
    {
      key: 'weekday',
      label: t('digital.timestamp.weekday'),
      value: formatWeekday(value.date, locale.value),
    },
    {
      key: 'relative',
      label: t('digital.timestamp.relative'),
      value: formatRelative(value.date, now.value, locale.value),
    },
  ]
})

const currentLocal = computed(() => formatLocal(new Date(now.value)))
const currentTimezone = computed(() => formatTimezoneOffset(new Date(now.value)))

function useCurrentTime() {
  input.value = String(Math.floor(Date.now() / 1000))
}
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Clock :size="17" />
          {{ t('digital.timestamp.current') }}
        </h3>
        <span class="inline-flex items-center gap-1.5 text-xs text-green-700 dark:text-green-400">
          <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500"></span>
          {{ t('digital.timestamp.live') }}
        </span>
      </div>

      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <div class="flex items-center gap-3 rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.timestamp.seconds') }}
            </p>
            <p
              class="mt-0.5 font-mono text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-100"
            >
              {{ currentSeconds }}
            </p>
          </div>
          <CopyButton
            :active="copiedKey === 'current-seconds'"
            @copy="copy('current-seconds', String(currentSeconds))"
          />
        </div>
        <div class="flex items-center gap-3 rounded-md bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.timestamp.milliseconds') }}
            </p>
            <p
              class="mt-0.5 font-mono text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-100"
            >
              {{ now }}
            </p>
          </div>
          <CopyButton
            :active="copiedKey === 'current-milliseconds'"
            @copy="copy('current-milliseconds', String(now))"
          />
        </div>
      </div>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
        {{ currentLocal }} · {{ currentTimezone }}
      </p>
    </section>

    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('digital.common.input') }}
      </h3>

      <div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_170px_auto] sm:items-end">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.timestamp.input') }}
          </span>
          <input
            v-model="input"
            type="text"
            spellcheck="false"
            :placeholder="t('digital.timestamp.placeholder')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.timestamp.unit') }}
          </span>
          <SelectField v-model="unit" :options="unitOptions" />
        </label>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="useCurrentTime"
        >
          <RefreshCw :size="14" />
          {{ t('digital.timestamp.now') }}
        </button>
      </div>

      <p v-if="invalid" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ t('digital.timestamp.invalid') }}
      </p>

      <div v-else-if="rows.length" class="mt-4 grid gap-2 sm:grid-cols-2">
        <div
          v-for="row in rows"
          :key="row.key"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ row.label }}</p>
            <p class="mt-0.5 font-mono text-sm break-all text-gray-900 dark:text-gray-100">
              {{ row.value }}
            </p>
          </div>
          <CopyButton :active="copiedKey === row.key" @copy="copy(row.key, row.value)" />
        </div>
      </div>

      <p class="mt-4 text-xs text-gray-500 dark:text-gray-400">
        {{ t('digital.timestamp.hint') }}
      </p>
    </section>
  </div>
</template>
