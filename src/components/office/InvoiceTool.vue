<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Check, Copy, LoaderCircle, ReceiptText } from 'lucide-vue-next'
import MultiImageInput from '@/components/office/MultiImageInput.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import { copyText, isImageFile, selectAllOnFocus } from '@/utils/office/common'
import { decodeQrImage, parseInvoiceQr } from '@/utils/office/qr'
import type { InvoiceInfo, ScanItemStatus } from '@/types/office'

interface InvoiceScanItem {
  id: number
  file: File
  name: string
  size: number
  url: string
  status: ScanItemStatus
  raw: string
  invoice: InvoiceInfo | null
}

const { t } = useI18n()

const mode = ref<'qr' | 'calc'>('qr')
const items = ref<InvoiceScanItem[]>([])
const copiedId = ref<number | null>(null)
let copyTimer: ReturnType<typeof setTimeout> | null = null
let nextId = 1
let queueRunning = false

const modeOptions = computed(() => [
  { value: 'qr', label: t('office.invoice.modeQr') },
  { value: 'calc', label: t('office.invoice.modeCalc') },
])

const doneCount = computed(() => items.value.filter((item) => item.status === 'done').length)
const failedCount = computed(() => items.value.filter((item) => item.status === 'error').length)

const amount = ref(1000)
const amountMode = ref<'withTax' | 'withoutTax'>('withTax')
const taxRate = ref(13)
const ratePresets = [13, 9, 6, 5, 3, 1]

const amountModeOptions = computed(() => [
  { value: 'withTax', label: t('office.invoice.amountWithTax') },
  { value: 'withoutTax', label: t('office.invoice.amountWithoutTax') },
])

const calc = computed(() => {
  const value = Number(amount.value)
  if (!Number.isFinite(value) || value < 0) return null
  const rate = Math.max(0, Number(taxRate.value) || 0) / 100
  if (amountMode.value === 'withTax') {
    const net = value / (1 + rate)
    return { net, tax: value - net, total: value }
  }
  const tax = value * rate
  return { net: value, tax, total: value + tax }
})

const INVOICE_TYPE_KEYS: Record<string, string> = {
  '01': 'office.invoice.type.01',
  '02': 'office.invoice.type.02',
  '03': 'office.invoice.type.03',
  '04': 'office.invoice.type.04',
  '08': 'office.invoice.type.08',
  '10': 'office.invoice.type.10',
  '11': 'office.invoice.type.11',
  '14': 'office.invoice.type.14',
  '15': 'office.invoice.type.15',
  '31': 'office.invoice.type.31',
  '32': 'office.invoice.type.32',
}

function invoiceTypeLabel(code?: string): string {
  if (!code) return ''
  const key = INVOICE_TYPE_KEYS[code]
  return key ? t(key) : code
}

function invoiceRows(info: InvoiceInfo | null) {
  if (!info) return []
  return [
    { label: t('office.invoice.type'), value: invoiceTypeLabel(info.type) },
    { label: t('office.invoice.code'), value: info.code },
    { label: t('office.invoice.number'), value: info.number },
    { label: t('office.invoice.amount'), value: info.amount },
    { label: t('office.invoice.date'), value: info.date },
    { label: t('office.invoice.checkCode'), value: info.checkCode },
  ].filter((row) => row.value)
}

async function decodeItem(id: number) {
  const item = items.value.find((entry) => entry.id === id)
  if (!item) return
  try {
    const decoded = await decodeQrImage(item.file)
    const current = items.value.find((entry) => entry.id === id)
    if (!current) return
    if (!decoded) {
      current.status = 'error'
      return
    }
    const parsed = parseInvoiceQr(decoded)
    if (!parsed) {
      current.status = 'error'
      return
    }
    current.raw = decoded
    current.invoice = parsed
    current.status = 'done'
  } catch {
    const current = items.value.find((entry) => entry.id === id)
    if (current) current.status = 'error'
  }
}

/** 串行处理队列，避免多张大图同时解码占用过多内存 */
async function runQueue() {
  if (queueRunning) return
  queueRunning = true
  try {
    for (;;) {
      const next = items.value.find((item) => item.status === 'pending')
      if (!next) break
      await decodeItem(next.id)
    }
  } finally {
    queueRunning = false
  }
}

function addFiles(files: File[]) {
  mode.value = 'qr'
  const images = files.filter(isImageFile)
  if (!images.length) return
  for (const file of images) {
    const id = nextId
    nextId += 1
    items.value.push({
      id,
      file,
      name: file.name || `image-${id}`,
      size: file.size,
      url: URL.createObjectURL(file),
      status: 'pending',
      raw: '',
      invoice: null,
    })
  }
  void runQueue()
}

function removeItem(id: number) {
  const index = items.value.findIndex((item) => item.id === id)
  if (index === -1) return
  const [removed] = items.value.splice(index, 1)
  URL.revokeObjectURL(removed.url)
  if (copiedId.value === id) copiedId.value = null
}

function clearAll() {
  for (const item of items.value) URL.revokeObjectURL(item.url)
  items.value = []
  copiedId.value = null
}

async function copyItem(item: InvoiceScanItem) {
  if (item.status !== 'done') return
  const lines = invoiceRows(item.invoice).map((row) => `${row.label}: ${row.value}`)
  if (item.raw) lines.push(`${t('office.invoice.raw')}: ${item.raw}`)
  try {
    await copyText(lines.join('\n'))
    copiedId.value = item.id
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedId.value = null
    }, 2000)
  } catch {
    copiedId.value = null
  }
}

function copyCalc() {
  if (!calc.value) return
  const lines = [
    `${t('office.invoice.net')}: ${formatMoney(calc.value.net)}`,
    `${t('office.invoice.tax')} (${taxRate.value}%): ${formatMoney(calc.value.tax)}`,
    `${t('office.invoice.total')}: ${formatMoney(calc.value.total)}`,
  ]
  void copyText(lines.join('\n'))
}

function formatMoney(value: number): string {
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

defineExpose({ addFiles })

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
  for (const item of items.value) URL.revokeObjectURL(item.url)
})
</script>

<template>
  <div class="space-y-5">
    <div class="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
      <button
        v-for="option in modeOptions"
        :key="option.value"
        type="button"
        class="rounded-md px-3 py-1.5 text-sm font-medium transition"
        :class="
          mode === option.value
            ? 'bg-white text-indigo-700 shadow-sm dark:bg-gray-700 dark:text-indigo-300'
            : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
        "
        @click="mode = option.value as 'qr' | 'calc'"
      >
        {{ option.label }}
      </button>
    </div>

    <template v-if="mode === 'qr'">
      <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
        <MultiImageInput
          :items="items"
          :prompt="t('office.invoice.qrPrompt')"
          :hint="t('office.invoice.hint')"
          @add="addFiles"
          @remove="removeItem"
          @clear="clearAll"
        />
      </section>

      <section
        v-if="items.length"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-2">
            <ReceiptText :size="17" class="text-indigo-600 dark:text-indigo-400" />
            <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
              {{ t('office.scan.result') }}
            </h3>
          </div>
          <span
            v-if="doneCount"
            class="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
          >
            {{ t('office.scan.multiple', { n: doneCount }) }}
          </span>
          <span
            v-if="failedCount"
            class="rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {{ t('office.scan.failedCount', { n: failedCount }) }}
          </span>
        </div>

        <div class="space-y-4">
          <article
            v-for="(item, index) in items"
            :key="item.id"
            class="rounded-lg border border-gray-200 p-4 dark:border-gray-800"
          >
            <div class="mb-2 flex min-w-0 flex-wrap items-center gap-2">
              <span class="text-xs font-medium text-gray-400 dark:text-gray-500">#{{ index + 1 }}</span>
              <span class="min-w-0 truncate text-xs text-gray-400 dark:text-gray-500">
                {{ item.name }}
              </span>
            </div>

            <div
              v-if="item.status === 'pending'"
              class="flex items-center gap-2 py-2 text-sm text-gray-500 dark:text-gray-400"
            >
              <LoaderCircle :size="15" class="animate-spin" />
              {{ t('office.common.processing') }}
            </div>

            <p v-else-if="item.status === 'error'" class="py-2 text-sm text-red-600 dark:text-red-400">
              {{ t('office.invoice.empty') }}
            </p>

            <template v-else>
              <dl
                v-if="invoiceRows(item.invoice).length"
                class="grid gap-3 rounded-md bg-gray-50 p-4 text-sm sm:grid-cols-2 dark:bg-gray-800/60"
              >
                <div v-for="row in invoiceRows(item.invoice)" :key="row.label" class="flex justify-between gap-3">
                  <dt class="text-gray-500 dark:text-gray-400">{{ row.label }}</dt>
                  <dd class="font-medium text-gray-800 dark:text-gray-200">{{ row.value }}</dd>
                </div>
              </dl>
              <div class="mt-3">
                <p class="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                  {{ t('office.invoice.raw') }}
                </p>
                <textarea
                  :value="item.raw"
                  readonly
                  rows="3"
                  class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-xs text-gray-700 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                ></textarea>
              </div>
            </template>

            <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                v-if="item.status === 'done'"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
                @click="copyItem(item)"
              >
                <Check v-if="copiedId === item.id" :size="14" class="text-green-600 dark:text-green-400" />
                <Copy v-else :size="14" />
                {{ copiedId === item.id ? t('office.common.copied') : t('office.invoice.copyInfo') }}
              </button>
            </div>
          </article>
        </div>
      </section>
    </template>

    <section
      v-else
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">{{ t('office.invoice.calcHint') }}</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.invoice.calcAmount') }}
          </span>
          <input
            v-model.number="amount"
            type="number"
            min="0"
            step="0.01"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.invoice.amountMode') }}
          </span>
          <SelectField v-model="amountMode" :options="amountModeOptions" />
        </label>
        <label class="block sm:col-span-2">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.invoice.taxRate') }}
          </span>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="rate in ratePresets"
              :key="rate"
              type="button"
              class="rounded-md border px-3 py-1.5 text-sm font-medium transition"
              :class="
                Number(taxRate) === rate
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                  : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
              "
              @click="taxRate = rate"
            >
              {{ rate }}%
            </button>
            <input
              v-model.number="taxRate"
              type="number"
              min="0"
              max="100"
              step="0.01"
              class="w-24 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </div>
        </label>
      </div>

      <div
        v-if="calc"
        class="mt-5 grid gap-3 rounded-md bg-gray-50 p-4 text-sm sm:grid-cols-3 dark:bg-gray-800/60"
      >
        <div>
          <p class="text-gray-500 dark:text-gray-400">{{ t('office.invoice.net') }}</p>
          <p class="mt-1 text-lg font-semibold text-gray-900 dark:text-gray-100">
            ¥ {{ formatMoney(calc.net) }}
          </p>
        </div>
        <div>
          <p class="text-gray-500 dark:text-gray-400">
            {{ t('office.invoice.tax') }}（{{ taxRate }}%）
          </p>
          <p class="mt-1 text-lg font-semibold text-gray-900 dark:text-gray-100">
            ¥ {{ formatMoney(calc.tax) }}
          </p>
        </div>
        <div>
          <p class="text-gray-500 dark:text-gray-400">{{ t('office.invoice.total') }}</p>
          <p class="mt-1 text-lg font-semibold text-indigo-700 dark:text-indigo-300">
            ¥ {{ formatMoney(calc.total) }}
          </p>
        </div>
      </div>
      <p v-else class="mt-4 text-sm text-red-600 dark:text-red-400">
        {{ t('office.invoice.invalidAmount') }}
      </p>

      <div class="mt-4 flex justify-end">
        <button
          type="button"
          :disabled="!calc"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="copyCalc"
        >
          <Copy :size="14" />
          {{ t('office.invoice.copyResult') }}
        </button>
      </div>
    </section>
  </div>
</template>
