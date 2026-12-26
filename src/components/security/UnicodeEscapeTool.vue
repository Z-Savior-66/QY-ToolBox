<script setup lang="ts">
import { computed, ref } from 'vue'
import { Type } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import {
  UnicodeEscapeError,
  decodeUnicodeEscapes,
  encodeUnicodeEscapes,
  type UnicodeDecodeErrorReason,
  type UnicodeNotation,
  type UnicodeScope,
} from '@/utils/security/unicodeEscape'
import { selectAllOnFocus } from '@/utils/office/common'
type Mode = 'encode' | 'decode'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const mode = ref<Mode>('encode')
const text = ref('')
const escapeInput = ref('')
const scope = ref<UnicodeScope>('nonAscii')
const notation = ref<UnicodeNotation>('utf16')
const uppercase = ref(true)

const modeOptions = computed<{ value: Mode; label: string }[]>(() => [
  { value: 'encode', label: t('security.unicode.encode') },
  { value: 'decode', label: t('security.unicode.decode') },
])

const scopeOptions = computed<{ value: UnicodeScope; label: string }[]>(() => [
  { value: 'nonAscii', label: t('security.unicode.scopeNonAscii') },
  { value: 'nonPrintable', label: t('security.unicode.scopeNonPrintable') },
  { value: 'all', label: t('security.unicode.scopeAll') },
])

const notationOptions = computed<{ value: UnicodeNotation; label: string }[]>(() => [
  { value: 'utf16', label: t('security.unicode.notationUtf16') },
  { value: 'codepoint', label: t('security.unicode.notationCodepoint') },
])

const encoded = computed(() =>
  encodeUnicodeEscapes(text.value, {
    scope: scope.value,
    notation: notation.value,
    uppercase: uppercase.value,
  }),
)

interface DecodeState {
  text: string
  error?: { reason: UnicodeDecodeErrorReason; index: number }
}

const decoded = computed<DecodeState>(() => {
  if (!escapeInput.value) return { text: '' }
  try {
    return { text: decodeUnicodeEscapes(escapeInput.value) }
  } catch (error) {
    if (error instanceof UnicodeEscapeError) {
      return { text: '', error: { reason: error.reason, index: error.index } }
    }
    return { text: '', error: { reason: 'invalidHex', index: 0 } }
  }
})

const errorText = computed(() => {
  const error = decoded.value.error
  if (!error) return ''
  const messages: Record<UnicodeDecodeErrorReason, string> = {
    incomplete: t('security.unicode.errorIncomplete'),
    invalidHex: t('security.unicode.errorInvalidHex'),
    outOfRange: t('security.unicode.errorOutOfRange'),
    surrogate: t('security.unicode.errorSurrogate'),
  }
  return t('security.unicode.errorAt', { index: error.index + 1, message: messages[error.reason] })
})

const resultText = computed(() => (mode.value === 'encode' ? encoded.value : decoded.value.text))
const metaText = computed(() =>
  resultText.value ? t('security.common.chars', { n: [...resultText.value].length }) : '',
)
</script>

<template>
  <div class="space-y-4">
    <SegmentedControl v-model="mode" :options="modeOptions" :full-width="false" />

    <div class="grid gap-5 lg:grid-cols-2">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Type :size="17" />
          {{ t('security.common.input') }}
        </h3>

        <textarea
          v-if="mode === 'encode'"
          v-model="text"
          spellcheck="false"
          :placeholder="t('security.unicode.textPlaceholder')"
          class="scrollbar-none mt-3 min-h-[220px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <textarea
          v-else
          v-model="escapeInput"
          spellcheck="false"
          :placeholder="t('security.unicode.escapePlaceholder')"
          class="scrollbar-none mt-3 min-h-[220px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>

        <div v-if="mode === 'encode'" class="mt-4 space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('security.unicode.scope') }}
              </span>
              <SelectField v-model="scope" :options="scopeOptions" />
            </label>
            <div>
              <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('security.unicode.notation') }}
              </span>
              <SegmentedControl v-model="notation" :options="notationOptions" />
            </div>
          </div>
          <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <ToggleSwitch v-model="uppercase" />
            {{ t('security.unicode.uppercase') }}
          </label>
        </div>

        <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
          {{ mode === 'encode' ? t('security.unicode.hintEncode') : t('security.unicode.hintDecode') }}
        </p>
      </section>

      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Type :size="17" />
            {{ t('security.unicode.result') }}
          </h3>
          <CopyButton
            :active="copiedKey === 'result'"
            :disabled="!resultText || !!errorText"
            @copy="copy('result', resultText)"
          />
        </div>

        <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">
          <span class="font-medium">{{ errorText }}</span>
        </p>

        <div
          v-else-if="resultText"
          class="scrollbar-none mt-3 min-h-[220px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <pre
            class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
            :class="mode === 'encode' ? 'font-mono' : 'font-sans'"
            >{{ resultText }}</pre>
        </div>
        <div
          v-else
          class="mt-3 flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <Type :size="30" />
        </div>

        <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
      </section>
    </div>
  </div>
</template>
