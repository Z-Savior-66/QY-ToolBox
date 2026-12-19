<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { FileDigit, FileText, Type } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  DECODABLE_CHARSETS,
  ENCODABLE_CHARSETS,
  decodeTextBytes,
  encodeTextBytes,
  formatBytesValue,
  parseBytesValue,
  type ByteFormat,
  type TextCharset,
} from '@/utils/security/textEncoding'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type CodecMode = 'encode' | 'decode'

const CHARSET_LABELS: Record<TextCharset, string> = {
  'utf-8': 'UTF-8',
  gbk: 'GBK',
  gb18030: 'GB18030',
  big5: 'Big5',
  'shift_jis': 'Shift_JIS',
  'euc-kr': 'EUC-KR',
  'utf-16le': 'UTF-16LE',
  'utf-16be': 'UTF-16BE',
  'windows-1252': 'Windows-1252',
}

const mode = ref<CodecMode>('encode')
const charset = ref<TextCharset>('utf-8')
const format = ref<ByteFormat>('hex')
const text = ref('')
const bytesInput = ref('')
const output = ref('')
const byteCount = ref(0)
const lossy = ref(false)
const invalid = ref(false)
let timer: number | undefined
let token = 0

const modeOptions = computed(() => [
  { value: 'encode' as const, label: t('security.textEncoding.encode') },
  { value: 'decode' as const, label: t('security.textEncoding.decode') },
])

const formatOptions = computed(() => [
  { value: 'hex' as const, label: t('security.textEncoding.hex') },
  { value: 'base64' as const, label: t('security.textEncoding.base64') },
  { value: 'percent' as const, label: t('security.textEncoding.percent') },
])

const charsetOptions = computed(() =>
  (mode.value === 'encode' ? ENCODABLE_CHARSETS : DECODABLE_CHARSETS).map((value) => ({
    value,
    label: CHARSET_LABELS[value],
  })),
)

const source = computed(() => (mode.value === 'encode' ? text.value : bytesInput.value))


async function run() {
  const current = ++token
  output.value = ''
  byteCount.value = 0
  lossy.value = false
  invalid.value = false
  if (!source.value) return

  if (mode.value === 'encode') {
    const result = await encodeTextBytes(text.value, charset.value)
    if (current !== token) return
    output.value = formatBytesValue(result.bytes, format.value)
    byteCount.value = result.bytes.length
    lossy.value = result.lossy
    return
  }

  const bytes = parseBytesValue(bytesInput.value, format.value)
  if (!bytes) {
    if (current === token) invalid.value = true
    return
  }
  const decoded = decodeTextBytes(bytes, charset.value)
  if (current !== token) return
  byteCount.value = bytes.length
  if (decoded === null) invalid.value = true
  else output.value = decoded
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => void run(), 120)
}

watch([text, bytesInput, format], schedule)
watch([mode, charset], () => {
  if (!charsetOptions.value.some((option) => option.value === charset.value)) {
    charset.value = 'utf-8'
  }
  schedule()
})

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  token++
})
</script>

<template>
  <div class="space-y-5">
    <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('security.textEncoding.mode') }}
        </p>
        <SegmentedControl v-model="mode" :options="modeOptions" />
      </div>
      <div>
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('security.textEncoding.charset') }}
        </p>
        <SelectField v-model="charset" :options="charsetOptions" />
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Type v-if="mode === 'encode'" :size="17" />
            <FileDigit v-else :size="17" />
            {{
              mode === 'encode'
                ? t('security.textEncoding.text')
                : t('security.textEncoding.bytes')
            }}
          </h3>
        </div>

        <textarea
          v-if="mode === 'encode'"
          v-model="text"
          spellcheck="false"
          :placeholder="t('security.textEncoding.placeholder')"
          class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <textarea
          v-else
          v-model="bytesInput"
          spellcheck="false"
          :placeholder="t('security.textEncoding.bytesPlaceholder')"
          class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>

        <div class="mt-4">
          <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('security.textEncoding.format') }}
          </p>
          <SegmentedControl v-model="format" :options="formatOptions" />
        </div>

        <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
          {{ t('security.textEncoding.hint') }}
        </p>
      </section>

      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <FileText v-if="mode === 'encode'" :size="17" />
            <Type v-else :size="17" />
            {{ t('security.textEncoding.result') }}
          </h3>
          <CopyButton
            :active="copiedKey === 'result'"
            :disabled="!output"
            @copy="copy('result', output)"
          />
        </div>

        <p v-if="invalid" class="mt-3 text-sm text-red-700 dark:text-red-400">
          {{ t('security.textEncoding.invalidBytes') }}
        </p>
        <p
          v-else-if="lossy"
          class="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          {{ t('security.textEncoding.lossy') }}
        </p>

        <div
          v-if="output"
          class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <pre
            class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
            :class="mode === 'encode' ? 'font-mono' : 'font-sans'"
            >{{ output }}</pre>
        </div>
        <div
          v-else
          class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <FileText v-if="mode === 'encode'" :size="30" />
          <Type v-else :size="30" />
          <p class="text-sm">{{ t('security.textEncoding.empty') }}</p>
        </div>

        <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
          <template v-if="byteCount">
            {{ CHARSET_LABELS[charset] }} · {{ t('security.textEncoding.byteCount', { n: byteCount }) }}
          </template>
        </p>
      </section>
    </div>
  </div>
</template>
