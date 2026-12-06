<script setup lang="ts">
import { computed, ref } from 'vue'
import { Binary, FileText } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { readFileText } from '@/utils/office/common'
import { radixToText, textToRadix, type TextRadixBase } from '@/utils/digital/textRadix'

const props = defineProps<{
  feature: string
}>()

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type SeparatorMode = 'space' | 'comma' | 'newline' | 'none'

const encodeMode = computed(() => props.feature === 'textToRadix')

const text = ref('')
const radixInput = ref('')
const base = ref('16')
const separator = ref<SeparatorMode>('space')
const uppercase = ref(true)
const pad = ref(true)

const baseNumber = computed(() => Number(base.value) as TextRadixBase)
const sourceValue = computed(() => (encodeMode.value ? text.value : radixInput.value))

const baseOptions = computed(() =>
  ['2', '8', '10', '16'].map((value) => ({
    value,
    label: t('digital.radix.base', { n: value }),
  })),
)

const separatorOptions = computed(() => [
  { value: 'space', label: t('digital.textRadix.sepSpace') },
  { value: 'comma', label: t('digital.textRadix.sepComma') },
  { value: 'newline', label: t('digital.textRadix.sepNewline') },
  { value: 'none', label: t('digital.textRadix.sepNone') },
])

const separatorChar = computed(() => {
  switch (separator.value) {
    case 'comma':
      return ', '
    case 'newline':
      return '\n'
    case 'none':
      return ''
    default:
      return ' '
  }
})

const encoded = computed(() =>
  textToRadix(text.value, {
    base: baseNumber.value,
    separator: separatorChar.value,
    uppercase: uppercase.value,
    pad: pad.value,
  }),
)

const decoded = computed(() => radixToText(radixInput.value, baseNumber.value))

const resultText = computed(() => (encodeMode.value ? encoded.value : decoded.value.text))

const errorText = computed(() => {
  if (encodeMode.value) return ''
  if (decoded.value.error === 'invalidToken') {
    return t('digital.textRadix.invalidToken', { token: decoded.value.invalidToken ?? '' })
  }
  if (decoded.value.error === 'invalidUtf8') {
    return t('digital.textRadix.invalidUtf8')
  }
  return ''
})

// 编码时统计源文本的 UTF-8 字节数，解码时统计还原文本的字节数
const byteCount = computed(
  () => new TextEncoder().encode(encodeMode.value ? text.value : decoded.value.text).length,
)
const charCount = computed(() => [...decoded.value.text].length)

const metaText = computed(() => {
  if (!resultText.value) return ''
  if (encodeMode.value) {
    return t('digital.textRadix.byteCount', { n: byteCount.value })
  }
  return `${t('digital.textRadix.byteCount', { n: byteCount.value })} · ${t(
    'digital.textRadix.charCount',
    { n: charCount.value },
  )}`
})

function clearInput() {
  if (encodeMode.value) text.value = ''
  else radixInput.value = ''
}

async function addFiles(files: File[]) {
  const file = files[0]
  if (!file) return
  try {
    const content = (await readFileText(file)).replace(/^﻿/, '')
    if (encodeMode.value) text.value = content
    else radixInput.value = content
  } catch {
    // 读取失败时保持现有内容
  }
}

defineExpose({ addFiles })
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <FileText v-if="encodeMode" :size="17" />
          <Binary v-else :size="17" />
          {{ encodeMode ? t('digital.textRadix.text') : t('digital.textRadix.radixData') }}
        </h3>
        <button
          v-if="sourceValue"
          type="button"
          class="rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          @click="clearInput"
        >
          {{ t('digital.common.clear') }}
        </button>
      </div>

      <textarea
        v-if="encodeMode"
        v-model="text"
        spellcheck="false"
        :placeholder="t('digital.textRadix.textPlaceholder')"
        class="scrollbar-none mt-3 min-h-[220px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      ></textarea>
      <textarea
        v-else
        v-model="radixInput"
        spellcheck="false"
        :placeholder="t('digital.textRadix.radixPlaceholder')"
        class="scrollbar-none mt-3 min-h-[220px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      ></textarea>

      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.textRadix.base') }}
          </span>
          <SelectField v-model="base" :options="baseOptions" />
        </label>
        <label v-if="encodeMode" class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.textRadix.separator') }}
          </span>
          <SelectField v-model="separator" :options="separatorOptions" />
        </label>
      </div>

      <div v-if="encodeMode && baseNumber !== 10" class="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        <label
          v-if="baseNumber === 16"
          class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
        >
          <ToggleSwitch v-model="uppercase" />
          {{ t('digital.textRadix.uppercase') }}
        </label>
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="pad" />
          {{ t('digital.textRadix.pad') }}
        </label>
      </div>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('digital.textRadix.hint') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('digital.textRadix.result') }}
        </h3>
        <CopyButton
          :active="copiedKey === 'result'"
          :disabled="!resultText"
          @copy="copy('result', resultText)"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div
        v-else-if="resultText"
        class="scrollbar-none mt-3 min-h-[220px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="font-mono text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 dark:text-gray-200"
          :class="{ 'font-sans': !encodeMode }"
          >{{ resultText }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <FileText :size="30" />
        <p class="text-sm">{{ t('digital.common.empty') }}</p>
      </div>

      <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
    </section>
  </div>
</template>
