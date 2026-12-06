<script setup lang="ts">
import { computed, ref } from 'vue'
import { Text, Type } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { encodeUtf8 } from '@/utils/security/encoding'
import { decodeUtf8Hex, encodeUtf8Hex } from '@/utils/security/utf8'

const props = defineProps<{ feature: string }>()

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type SeparatorMode = 'space' | 'comma' | 'newline' | 'none'

const encodeMode = computed(() => props.feature === 'utf8Encode')

const text = ref('')
const hexInput = ref('')
const uppercase = ref(true)
const prefix = ref(false)
const separator = ref<SeparatorMode>('space')

const separatorOptions = computed(() => [
  { value: 'space' as const, label: t('security.utf8.sepSpace') },
  { value: 'comma' as const, label: t('security.utf8.sepComma') },
  { value: 'newline' as const, label: t('security.utf8.sepNewline') },
  { value: 'none' as const, label: t('security.utf8.sepNone') },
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
  encodeUtf8Hex(text.value, {
    uppercase: uppercase.value,
    prefix: prefix.value,
    separator: separatorChar.value,
  }),
)

const decoded = computed(() => decodeUtf8Hex(hexInput.value))

const errorText = computed(() => {
  if (encodeMode.value || !hexInput.value.trim()) return ''
  if (decoded.value.error === 'invalidHex') return t('security.utf8.invalidHex')
  if (decoded.value.error === 'invalidUtf8') return t('security.utf8.invalidUtf8')
  return ''
})

const resultText = computed(() => (encodeMode.value ? encoded.value : decoded.value.text))

const hasSource = computed(() =>
  encodeMode.value ? text.value.length > 0 : hexInput.value.length > 0,
)

const metaText = computed(() => {
  if (!resultText.value) return ''
  if (encodeMode.value) {
    return `${t('security.common.bytes', { n: encodeUtf8(text.value).length })} · ${t(
      'security.common.chars',
      { n: [...text.value].length },
    )}`
  }
  return `${t('security.common.bytes', { n: encodeUtf8(decoded.value.text).length })} · ${t(
    'security.common.chars',
    { n: [...decoded.value.text].length },
  )}`
})

function clearInput() {
  if (encodeMode.value) text.value = ''
  else hexInput.value = ''
}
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
          <Type v-if="encodeMode" :size="17" />
          <Text v-else :size="17" />
          {{ t('security.common.input') }}
        </h3>
        <button
          v-if="hasSource"
          type="button"
          class="rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          @click="clearInput"
        >
          {{ t('security.common.clear') }}
        </button>
      </div>

      <textarea
        v-if="encodeMode"
        v-model="text"
        spellcheck="false"
        :placeholder="t('security.utf8.textPlaceholder')"
        class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      ></textarea>
      <textarea
        v-else
        v-model="hexInput"
        spellcheck="false"
        :placeholder="t('security.utf8.hexPlaceholder')"
        class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      ></textarea>

      <template v-if="encodeMode">
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('security.utf8.separator') }}
            </span>
            <SelectField v-model="separator" :options="separatorOptions" />
          </label>
          <div class="flex flex-wrap items-end gap-x-5 gap-y-2 pb-2">
            <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <ToggleSwitch v-model="uppercase" />
              {{ t('security.utf8.uppercase') }}
            </label>
            <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <ToggleSwitch v-model="prefix" />
              {{ t('security.utf8.prefix') }}
            </label>
          </div>
        </div>
      </template>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('security.utf8.hint') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Type v-if="encodeMode" :size="17" />
          <Text v-else :size="17" />
          {{ encodeMode ? t('security.utf8.encoded') : t('security.utf8.decoded') }}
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
        class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
          :class="encodeMode ? 'font-mono' : 'font-sans'"
          >{{ resultText }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Type v-if="encodeMode" :size="30" />
        <Text v-else :size="30" />
        <p class="text-sm">{{ t('security.common.empty') }}</p>
      </div>

      <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
    </section>
  </div>
</template>
