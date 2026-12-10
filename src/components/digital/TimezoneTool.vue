<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowLeftRight, Clock } from 'lucide-vue-next'
import TimeZoneSelect from '@/components/digital/TimeZoneSelect.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import {
  currentTimeZone,
  formatOffset,
  formatZoned,
  getZonedParts,
  listTimeZones,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
  zonedTimeToDate,
  zoneOffsetMinutes,
} from '@/utils/digital/timezone'

const { t, locale } = useI18n()

const zones = listTimeZones()
const sourceZone = ref(currentTimeZone())
const targetZone = ref(sourceZone.value === 'UTC' ? 'Asia/Shanghai' : 'UTC')
const dateValue = ref('')

const parts = computed(() => parseDateTimeLocalValue(dateValue.value))
const sourceDate = computed(() =>
  parts.value ? zonedTimeToDate(parts.value, sourceZone.value) : null,
)

const resultText = computed(() => {
  if (!sourceDate.value) return ''
  return formatZoned(sourceDate.value, targetZone.value, locale.value, { withOffset: true })
})

const offsetText = computed(() => {
  if (!sourceDate.value) return ''
  return formatOffset(zoneOffsetMinutes(sourceDate.value, targetZone.value))
})

const isoText = computed(() => sourceDate.value?.toISOString() ?? '')

const localText = computed(() =>
  sourceDate.value
    ? formatZoned(sourceDate.value, currentTimeZone(), locale.value, { withOffset: true })
    : '',
)

const utcText = computed(() =>
  sourceDate.value ? formatZoned(sourceDate.value, 'UTC', locale.value, { withOffset: true }) : '',
)

// 切换源时区时保留同一时刻，日期输入框改写为新时区的墙上时间
watch(sourceZone, (zone, previous) => {
  const current = parseDateTimeLocalValue(dateValue.value)
  if (!current) return
  const instant = zonedTimeToDate(current, previous)
  if (instant) dateValue.value = toDateTimeLocalValue(getZonedParts(instant, zone))
})

function setNow() {
  dateValue.value = toDateTimeLocalValue(getZonedParts(new Date(), sourceZone.value))
}

function swapZones() {
  const source = sourceZone.value
  sourceZone.value = targetZone.value
  targetZone.value = source
}

onMounted(setNow)
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div class="space-y-3">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.timezone.from') }}
            </span>
            <TimeZoneSelect v-model="sourceZone" :options="zones" />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.timezone.date') }}
            </span>
            <div class="flex gap-2">
              <input
                v-model="dateValue"
                type="datetime-local"
                step="1"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:[color-scheme:dark]"
              />
              <button
                type="button"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                @click="setNow"
              >
                <Clock :size="15" />
                {{ t('digital.timezone.now') }}
              </button>
            </div>
          </label>
        </div>

        <div class="space-y-3">
          <div class="flex items-end gap-2">
            <label class="block min-w-0 flex-1">
              <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('digital.timezone.to') }}
              </span>
              <TimeZoneSelect v-model="targetZone" :options="zones" />
            </label>
            <button
              type="button"
              class="mb-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-300 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              :aria-label="t('digital.timezone.to')"
              @click="swapZones"
            >
              <ArrowLeftRight :size="15" />
            </button>
          </div>
          <p class="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.hint') }}
          </p>
        </div>
      </div>
    </section>

    <section
      v-if="sourceDate"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.result') }} · {{ targetZone }}
          </p>
          <p class="mt-1 text-2xl font-semibold text-gray-900 dark:text-gray-100">
            {{ resultText }}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <span
            class="rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            {{ offsetText }}
          </span>
          <CopyButton :value="resultText" />
        </div>
      </div>

      <dl
        class="mt-4 grid gap-2 border-t border-gray-100 pt-4 text-sm dark:border-gray-800 sm:grid-cols-2"
      >
        <div class="flex items-baseline justify-between gap-3 sm:block">
          <dt class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.iso') }}
          </dt>
          <dd class="font-mono text-gray-800 dark:text-gray-200">{{ isoText }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-3 sm:block">
          <dt class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.local') }}
          </dt>
          <dd class="text-gray-800 dark:text-gray-200">{{ localText }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-3 sm:col-span-2 sm:block">
          <dt class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.utc') }}
          </dt>
          <dd class="text-gray-800 dark:text-gray-200">{{ utcText }}</dd>
        </div>
      </dl>
    </section>

    <p
      v-else-if="parts"
      class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
    >
      {{ t('digital.timezone.invalid') }}
    </p>
  </div>
</template>
