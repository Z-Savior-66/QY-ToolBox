<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Download, FileCode, QrCode } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import {
  buildQrText,
  renderQrCanvas,
  renderQrSvg,
  type QrContentType,
  type QrRenderOptions,
} from '@/utils/office/qr'
import { canvasToBlob, downloadBlob, selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

const contentType = ref<QrContentType>('text')
const text = ref('')
const wifi = reactive({
  ssid: '',
  password: '',
  security: 'WPA' as 'WPA' | 'WEP' | 'nopass',
  hidden: false,
})
const vcard = reactive({ name: '', phone: '', email: '', org: '', title: '' })

const size = ref(320)
const margin = ref(2)
const ecc = ref<'L' | 'M' | 'Q' | 'H'>('M')
const dark = ref('#111827')
const light = ref('#ffffff')

const canvasRef = ref<HTMLCanvasElement | null>(null)
const errorText = ref('')
const hasPreview = ref(false)
let renderTimer: ReturnType<typeof setTimeout> | null = null

const contentTypeOptions = computed(() => [
  { value: 'text', label: t('office.qr.typeText') },
  { value: 'wifi', label: t('office.qr.typeWifi') },
  { value: 'vcard', label: t('office.qr.typeVcard') },
])
const eccOptions = [
  { value: 'L', label: 'L · 7%' },
  { value: 'M', label: 'M · 15%' },
  { value: 'Q', label: 'Q · 25%' },
  { value: 'H', label: 'H · 30%' },
]
const securityOptions = computed(() => [
  { value: 'WPA', label: t('office.qr.securityWpa') },
  { value: 'WEP', label: t('office.qr.securityWep') },
  { value: 'nopass', label: t('office.qr.securityNone') },
])

const content = computed(() =>
  buildQrText({ type: contentType.value, text: text.value, wifi, vcard }),
)

const renderOptions = computed<QrRenderOptions>(() => ({
  size: Math.max(96, Math.min(2048, size.value || 320)),
  margin: Math.max(0, Math.min(16, margin.value || 0)),
  errorCorrectionLevel: ecc.value,
  dark: dark.value,
  light: light.value,
}))

function scheduleRender() {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => void render(), 120)
}

async function render() {
  if (!content.value.trim()) {
    errorText.value = t('office.qr.empty')
    hasPreview.value = false
    return
  }
  try {
    if (!canvasRef.value) return
    await renderQrCanvas(canvasRef.value, content.value, renderOptions.value)
    errorText.value = ''
    hasPreview.value = true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    errorText.value = /too big|code length overflow/i.test(message)
      ? t('office.qr.tooLong')
      : t('office.common.error')
    hasPreview.value = false
  }
}

watch([content, renderOptions], scheduleRender, { deep: true })

async function downloadPng() {
  if (!canvasRef.value || !hasPreview.value) return
  const blob = await canvasToBlob(canvasRef.value)
  downloadBlob(blob, 'qrcode.png')
}

async function downloadSvg() {
  if (!content.value.trim()) return
  try {
    const svg = await renderQrSvg(content.value, renderOptions.value)
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'qrcode.svg')
  } catch {
    errorText.value = t('office.common.error')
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
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.qr.type') }}
        </label>
        <div class="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
          <button
            v-for="option in contentTypeOptions"
            :key="option.value"
            type="button"
            class="rounded-md px-3 py-1.5 text-sm font-medium transition"
            :class="
              contentType === option.value
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-gray-700 dark:text-indigo-300'
                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
            "
            @click="contentType = option.value as QrContentType"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <template v-if="contentType === 'text'">
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.qr.content') }}
          </label>
          <textarea
            v-model="text"
            rows="6"
            class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            :placeholder="t('office.qr.contentPlaceholder')"
            @focus="selectAllOnFocus"
          ></textarea>
        </div>
      </template>

      <template v-else-if="contentType === 'wifi'">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.wifiSsid') }}
            </span>
            <input
              v-model="wifi.ssid"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.wifiSsidPlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.wifiPassword') }}
            </span>
            <input
              v-model="wifi.password"
              type="text"
              autocomplete="off"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.wifiPasswordPlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.wifiSecurity') }}
            </span>
            <SelectField v-model="wifi.security" :options="securityOptions" />
          </label>
          <label class="mt-6 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <input v-model="wifi.hidden" type="checkbox" class="h-4 w-4 rounded border-gray-300" />
            {{ t('office.qr.wifiHidden') }}
          </label>
        </div>
      </template>

      <template v-else>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.vcardName') }}
            </span>
            <input
              v-model="vcard.name"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.vcardNamePlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.vcardPhone') }}
            </span>
            <input
              v-model="vcard.phone"
              type="tel"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.vcardPhonePlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.vcardEmail') }}
            </span>
            <input
              v-model="vcard.email"
              type="email"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.vcardEmailPlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.vcardOrg') }}
            </span>
            <input
              v-model="vcard.org"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.vcardOrgPlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.vcardTitle') }}
            </span>
            <input
              v-model="vcard.title"
              type="text"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              :placeholder="t('office.qr.vcardTitlePlaceholder')"
              @focus="selectAllOnFocus"
            />
          </label>
        </div>
      </template>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.qr.size') }}
          </span>
          <input
            v-model.number="size"
            type="number"
            min="96"
            max="2048"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.qr.margin') }}
          </span>
          <input
            v-model.number="margin"
            type="number"
            min="0"
            max="16"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.qr.ecc') }}
          </span>
          <SelectField v-model="ecc" :options="eccOptions" />
        </label>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.dark') }}
            </span>
            <ColorPickerField v-model="dark" />
          </div>
          <div>
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('office.qr.light') }}
            </span>
            <ColorPickerField v-model="light" />
          </div>
        </div>
      </div>
      <p class="text-xs text-gray-400 dark:text-gray-500">{{ t('office.qr.autoRefresh') }}</p>
    </section>

    <section class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        <QrCode :size="16" />
        {{ t('office.common.preview') }}
      </div>
      <div class="mt-4 flex flex-1 items-center justify-center">
        <div class="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-md border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/40">
          <canvas
            v-show="hasPreview"
            ref="canvasRef"
            class="max-h-full max-w-full rounded"
            :style="{ width: `${Math.min(renderOptions.size, 280)}px` }"
          ></canvas>
          <p v-if="!hasPreview" class="max-w-[220px] text-center text-sm text-gray-400 dark:text-gray-500">
            {{ errorText || t('office.qr.empty') }}
          </p>
        </div>
      </div>
      <p v-if="errorText && hasPreview" class="mt-3 text-sm text-red-600 dark:text-red-400">
        {{ errorText }}
      </p>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          :disabled="!content.trim()"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="downloadSvg"
        >
          <FileCode :size="15" />
          SVG
        </button>
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          @click="downloadPng"
        >
          <Download :size="15" />
          PNG
        </button>
      </div>
    </section>
  </div>
</template>
