<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Download, Dices, FileJson, LoaderCircle, TableProperties } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { downloadBlob, selectAllOnFocus } from '@/utils/office/common'
import { generateMockData, type MockDataset, type MockRow } from '@/utils/office/mockData'

const { t } = useI18n()

type OutputFormat = 'json' | 'csv'

const dataset = ref<MockDataset>('users')
const count = ref(20)
const format = ref<OutputFormat>('json')
const rows = ref<MockRow[]>([])
const generating = ref(false)
let timer: number | undefined
let token = 0

const datasetOptions = computed(() => [
  { value: 'users', label: t('office.mockData.users') },
  { value: 'products', label: t('office.mockData.products') },
  { value: 'companies', label: t('office.mockData.companies') },
  { value: 'addresses', label: t('office.mockData.addresses') },
])

const formatOptions = computed(() => [
  { value: 'json' as const, label: 'JSON' },
  { value: 'csv' as const, label: 'CSV' },
])

const headers = computed(() => (rows.value[0] ? Object.keys(rows.value[0]) : []))

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const output = computed(() => {
  if (!rows.value.length) return ''
  if (format.value === 'json') return JSON.stringify(rows.value, null, 2)
  return [
    headers.value.join(','),
    ...rows.value.map((row) => headers.value.map((key) => csvCell(row[key])).join(',')),
  ].join('\r\n')
})

const extension = computed(() => (format.value === 'json' ? 'json' : 'csv'))

async function generate() {
  const current = ++token
  generating.value = true
  try {
    const data = await generateMockData(dataset.value, count.value)
    if (current === token) rows.value = data
  } catch {
    if (current === token) rows.value = []
  } finally {
    if (current === token) generating.value = false
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(generate, 220)
}

function downloadResult() {
  if (!output.value) return
  // Excel 需要 BOM 才能正确识别 UTF-8 中文
  const content = format.value === 'csv' ? '\uFEFF' + output.value : output.value
  const type =
    format.value === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
  downloadBlob(new Blob([content], { type }), `测试数据-${dataset.value}.${extension.value}`)
}

watch([dataset, count], schedule)

onMounted(generate)
onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  token++
})
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_150px_220px] sm:items-end">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.mockData.dataset') }}
          </span>
          <SelectField v-model="dataset" :options="datasetOptions" />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.mockData.count') }}
          </span>
          <input
            v-model.number="count"
            type="number"
            min="1"
            max="500"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <div>
          <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.mockData.format') }}
          </p>
          <SegmentedControl v-model="format" :options="formatOptions" />
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          :disabled="generating"
          @click="generate"
        >
          <LoaderCircle v-if="generating" :size="15" class="animate-spin" />
          <Dices v-else :size="15" />
          {{ t('office.mockData.generate') }}
        </button>
      </div>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <TableProperties :size="17" />
          {{ t('office.mockData.preview') }}
        </h3>
        <span class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('office.mockData.rows', { n: rows.length }) }}
        </span>
      </div>

      <div
        v-if="rows.length"
        class="scrollbar-thin mt-3 max-h-[420px] overflow-auto rounded-md border border-gray-200 dark:border-gray-800"
      >
        <table class="w-full border-collapse text-left text-sm">
          <thead class="sticky top-0 z-10 bg-gray-50 dark:bg-gray-800">
            <tr>
              <th
                v-for="header in headers"
                :key="header"
                class="border-b border-gray-200 px-3 py-2 font-medium whitespace-nowrap text-gray-600 dark:border-gray-700 dark:text-gray-300"
              >
                {{ header }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in rows"
              :key="index"
              class="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
            >
              <td
                v-for="header in headers"
                :key="header"
                class="px-3 py-1.5 align-top whitespace-nowrap text-gray-700 dark:text-gray-300"
              >
                {{ row[header] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <TableProperties :size="30" />
        <p class="text-sm">{{ t('office.mockData.empty') }}</p>
      </div>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <FileJson :size="17" />
          {{ t('office.mockData.output') }}
        </h3>
        <div class="flex items-center gap-1">
          <button
            v-if="output"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            @click="downloadResult"
          >
            <Download :size="14" />
            {{ t('office.mockData.download', { ext: extension.toUpperCase() }) }}
          </button>
          <CopyButton v-if="output" :value="output" />
        </div>
      </div>
      <pre
        v-if="output"
        class="scrollbar-none mt-3 max-h-[360px] overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-200"
        >{{ output }}</pre>
      <div
        v-else
        class="mt-3 flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <FileJson :size="30" />
        <p class="text-sm">{{ t('office.mockData.empty') }}</p>
      </div>
    </section>
  </div>
</template>
