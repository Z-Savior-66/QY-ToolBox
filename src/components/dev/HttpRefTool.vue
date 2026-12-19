<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search, X } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import { useI18n } from '@/composables/useI18n'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  HTTP_METHODS,
  HTTP_STATUSES,
  loadMimeTypes,
  type MimeType,
} from '@/utils/dev/httpReference'

const { t, locale } = useI18n()

type Tab = 'status' | 'method' | 'mime'

const tab = ref<Tab>('status')
const query = ref('')
const mimes = ref<MimeType[]>([])
const loadingMime = ref(false)

const tabOptions = computed(() => [
  { value: 'status' as const, label: t('dev.http.status') },
  { value: 'method' as const, label: t('dev.http.method') },
  { value: 'mime' as const, label: t('dev.http.mime') },
])

const searchPlaceholder = computed(() =>
  tab.value === 'mime' ? t('dev.http.searchMime') : t('dev.http.searchPlaceholder'),
)

const normalizedQuery = computed(() => query.value.trim().toLowerCase())

const filteredStatuses = computed(() => {
  const keyword = normalizedQuery.value
  if (!keyword) return HTTP_STATUSES
  return HTTP_STATUSES.filter((item) =>
    `${item.code} ${item.name} ${item.zh} ${item.en}`.toLowerCase().includes(keyword),
  )
})

const filteredMethods = computed(() => {
  const keyword = normalizedQuery.value
  if (!keyword) return HTTP_METHODS
  return HTTP_METHODS.filter((item) =>
    `${item.name} ${item.zh} ${item.en}`.toLowerCase().includes(keyword),
  )
})

const filteredMimes = computed(() => {
  const keyword = normalizedQuery.value
  if (!keyword) return mimes.value
  return mimes.value.filter(
    (item) =>
      item.type.includes(keyword) || item.extensions.some((ext) => ext.includes(keyword)),
  )
})

const resultCount = computed(() => {
  if (tab.value === 'status') return filteredStatuses.value.length
  if (tab.value === 'method') return filteredMethods.value.length
  return filteredMimes.value.length
})

function statusBadgeClass(code: number): string {
  switch (Math.floor(code / 100)) {
    case 1:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
    case 2:
      return 'bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-300'
    case 3:
      return 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
    case 4:
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
    default:
      return 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
  }
}

function description(zh: string, en: string): string {
  return locale.value === 'zh' ? zh : en
}

async function ensureMimes() {
  if (mimes.value.length || loadingMime.value) return
  loadingMime.value = true
  try {
    mimes.value = await loadMimeTypes()
  } finally {
    loadingMime.value = false
  }
}

watch(
  tab,
  (value) => {
    if (value === 'mime') void ensureMimes()
  },
  { immediate: true },
)

watch(tab, () => {
  query.value = ''
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="w-full max-w-md">
        <SegmentedControl v-model="tab" :options="tabOptions" />
      </div>
      <div class="relative w-full sm:max-w-xs">
        <Search
          :size="15"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
        />
        <input
          v-model="query"
          type="text"
          spellcheck="false"
          :placeholder="searchPlaceholder"
          class="w-full rounded-md border border-gray-300 bg-white py-2 pr-8 pl-9 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        />
        <button
          v-if="query"
          type="button"
          class="absolute top-1/2 right-2.5 -translate-y-1/2 text-gray-400 transition hover:text-gray-600 dark:hover:text-gray-200"
          @click="query = ''"
        >
          <X :size="14" />
        </button>
      </div>
    </div>

    <section
      class="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
    >
      <template v-if="tab === 'status'">
        <div
          v-for="item in filteredStatuses"
          :key="item.code"
          class="flex items-start gap-3 border-b border-gray-100 px-4 py-2.5 last:border-b-0 dark:border-gray-800"
        >
          <span
            class="mt-0.5 inline-flex w-12 shrink-0 justify-center rounded-md px-1 py-0.5 font-mono text-xs font-semibold"
            :class="statusBadgeClass(item.code)"
          >
            {{ item.code }}
          </span>
          <div class="min-w-0">
            <p class="text-sm font-medium text-gray-900 dark:text-gray-100">{{ item.name }}</p>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ description(item.zh, item.en) }}
            </p>
          </div>
        </div>
        <p
          v-if="!filteredStatuses.length"
          class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400"
        >
          {{ t('dev.http.empty') }}
        </p>
      </template>

      <template v-else-if="tab === 'method'">
        <div
          v-for="item in filteredMethods"
          :key="item.name"
          class="border-b border-gray-100 px-4 py-2.5 last:border-b-0 dark:border-gray-800"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm font-semibold text-gray-900 dark:text-gray-100">
              {{ item.name }}
            </span>
            <span
              class="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              {{ t('dev.http.safe') }}: {{ item.safe ? t('dev.http.yes') : t('dev.http.no') }}
            </span>
            <span
              class="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              {{ t('dev.http.idempotent') }}:
              {{ item.idempotent ? t('dev.http.yes') : t('dev.http.no') }}
            </span>
          </div>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ description(item.zh, item.en) }}
          </p>
        </div>
        <p
          v-if="!filteredMethods.length"
          class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400"
        >
          {{ t('dev.http.empty') }}
        </p>
        <p
          v-if="filteredMethods.length"
          class="border-t border-gray-100 bg-gray-50 px-4 py-2.5 text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-400"
        >
          {{ t('dev.http.safeHint') }}
        </p>
      </template>

      <template v-else>
        <p
          v-if="loadingMime"
          class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400"
        >
          {{ t('dev.http.loading') }}
        </p>
        <template v-else>
          <div class="scrollbar-thin max-h-[560px] overflow-auto">
            <div
              v-for="item in filteredMimes"
              :key="item.type"
              class="flex items-start justify-between gap-4 border-b border-gray-100 px-4 py-2.5 last:border-b-0 dark:border-gray-800"
            >
              <span class="min-w-0 font-mono text-sm break-all text-gray-800 dark:text-gray-200">
                {{ item.type }}
              </span>
              <span class="shrink-0 text-right font-mono text-xs text-gray-500 dark:text-gray-400">
                {{ item.extensions.join(', ') }}
              </span>
            </div>
          </div>
          <p
            v-if="!filteredMimes.length"
            class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400"
          >
            {{ t('dev.http.empty') }}
          </p>
        </template>
      </template>
    </section>

    <p v-if="tab !== 'mime' || !loadingMime" class="text-xs text-gray-500 dark:text-gray-400">
      {{ t('dev.http.count', { n: resultCount }) }}
    </p>
  </div>
</template>
