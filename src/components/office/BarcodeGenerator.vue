<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Barcode, Download, FileCode } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { canvasToBlob, downloadBlob, selectAllOnFocus } from '@/utils/office/common'
import { BARCODE_FORMATS } from '@/utils/office/qr'

const { t } = useI18n()

const format = ref('CODE128')
const value = ref('')
const barWidth = ref(2)
const height = ref(100)
const displayValue = ref(true)
const fontSize = ref(16)
const margin = ref(20)
const lineColor = ref('#111827')
const background = ref('#ffffff')

const canvasRef = ref<HTMLCanvasElement | null>(null)
const errorText = ref('')
const hasPreview = ref(false)
let renderTimer: ReturnType<typeof setTimeout> | null = null

const formatOptions = BARCODE_FORMATS.map((item) => ({ value: item.value, label: item.label }))
const currentFormat = computed(
  () => BARCODE_FORMATS.find((item) => item.value === format.value) ?? BARCODE_FORMATS[0],
)

const barcodeOptions = computed(() => ({
  format: format.value,
  width: Math.max(1, Math.min(8, barWidth.value || 2)),
  height: Math.max(24, Math.min(300, height.value || 100)),
  displayValue: displayValue.value,
  fontSize: Math.max(8, Math.min(48, fontSize.value || 16)),
  margin: Math.max(0, Math.min(60, margin.value || 0)),
  lineColor: lineColor.value,
  background: background.value,
}))

async function loadJsBarcode() {
  const mod = await import('jsbarcode')
  return mod.default ?? mod
}

function scheduleRender() {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => void render(), 120)
}

async function render() {
  if (!value.value) {
    errorText.value = ''
    hasPreview.value = false
    return
  }
  const canvas = canvasRef.value
  if (!canvas) return
  try {
    const JsBarcode = await loadJsBarcode()
    JsBarcode(canvas, value.value, barcodeOptions.value)
    errorText.value = ''
    hasPreview.value = true
  } catch {
    errorText.value = t('office.barcode.invalid')
    hasPreview.value = false
  }
}

watch([value, barcodeOptions], scheduleRender, { deep: true })

async function downloadPng() {
  if (!canvasRef.value || !hasPreview.value) return
  const blob = await canvasToBlob(canvasRef.value)
  downloadBlob(blob, `barcode-${format.value.toLowerCase()}.png`)
}

async function downloadSvg() {
  if (!value.value || !hasPreview.value) return
  try {
    const JsBarcode = await loadJsBarcode()
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, value.value, barcodeOptions.value)
    const source = new XMLSerializer().serializeToString(svg)
    const svgText = `<?xml version="1.0" encoding="UTF-8"?>\n${source}`
    downloadBlob(
      new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }),
      `barcode-${format.value.toLowerCase()}.svg`,
    )
  } catch {
    errorText.value = t('office.barcode.invalid')
  }
}

onMounted(() => {
  void render()
})

onBeforeUnmount(() => {
  if (renderTimer) clearTimeout(renderTimer)
})
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
    <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.format') }}
          </span>
          <SelectField v-model="format" :options="formatOptions" />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.content') }}
          </span>
          <input
            v-model="value"
            type="text"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            :placeholder="t('office.barcode.contentPlaceholder')"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>
      <p class="text-xs text-gray-500 dark:text-gray-400">
        {{ t(currentFormat.hintKey) }}
      </p>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.width') }}
          </span>
          <input
            v-model.number="barWidth"
            type="number"
            min="1"
            max="8"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.height') }}
          </span>
          <input
            v-model.number="height"
            type="number"
            min="24"
            max="300"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.margin') }}
          </span>
          <input
            v-model.number="margin"
            type="number"
            min="0"
            max="60"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.fontSize') }}
          </span>
          <input
            v-model.number="fontSize"
            type="number"
            min="8"
            max="48"
            :disabled="!displayValue"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <div>
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.lineColor') }}
          </span>
          <ColorPickerField v-model="lineColor" />
        </div>
        <div>
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.barcode.background') }}
          </span>
          <ColorPickerField v-model="background" />
        </div>
      </div>

      <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <ToggleSwitch v-model="displayValue" />
        {{ t('office.barcode.showText') }}
      </label>
    </section>

    <section class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        <Barcode :size="16" />
        {{ t('office.common.preview') }}
      </div>
      <div class="mt-4 flex min-h-[200px] flex-1 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/40">
        <canvas v-show="hasPreview" ref="canvasRef" class="max-h-[260px] max-w-full"></canvas>
        <p v-if="!hasPreview" class="max-w-[220px] text-center text-sm text-gray-500 dark:text-gray-400">
          {{ errorText || t('office.barcode.contentPlaceholder') }}
        </p>
      </div>
      <p v-if="errorText && hasPreview" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ errorText }}
      </p>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="downloadSvg"
        >
          <FileCode :size="15" />
          SVG
        </button>
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="downloadPng"
        >
          <Download :size="15" />
          PNG
        </button>
      </div>
    </section>
  </div>
</template>
