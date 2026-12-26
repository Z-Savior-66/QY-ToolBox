<script setup lang="ts">
import { computed, ref } from 'vue'
import { CodeXml } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import {
  decodeHtmlEntities,
  encodeHtmlEntities,
  type HtmlEntityStyle,
} from '@/utils/security/htmlEntities'
import { selectAllOnFocus } from '@/utils/office/common'
type Mode = 'encode' | 'decode'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const mode = ref<Mode>('encode')
const text = ref('')
const entityInput = ref('')
const style = ref<HtmlEntityStyle>('named')
const specialOnly = ref(false)
const uppercase = ref(true)

const modeOptions = computed<{ value: Mode; label: string }[]>(() => [
  { value: 'encode', label: t('security.htmlEntity.encode') },
  { value: 'decode', label: t('security.htmlEntity.decode') },
])

const styleOptions = computed<{ value: HtmlEntityStyle; label: string }[]>(() => [
  { value: 'named', label: t('security.htmlEntity.named') },
  { value: 'decimal', label: t('security.htmlEntity.decimal') },
  { value: 'hex', label: t('security.htmlEntity.hex') },
])

const encoded = computed(() =>
  encodeHtmlEntities(text.value, {
    style: style.value,
    specialOnly: specialOnly.value,
    uppercase: uppercase.value,
  }),
)

const decoded = computed(() => (entityInput.value ? decodeHtmlEntities(entityInput.value) : ''))

const resultText = computed(() => (mode.value === 'encode' ? encoded.value : decoded.value))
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
          <CodeXml :size="17" />
          {{ t('security.common.input') }}
        </h3>

        <textarea
          v-if="mode === 'encode'"
          v-model="text"
          spellcheck="false"
          :placeholder="t('security.htmlEntity.textPlaceholder')"
          class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <textarea
          v-else
          v-model="entityInput"
          spellcheck="false"
          :placeholder="t('security.htmlEntity.entityPlaceholder')"
          class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>

        <div v-if="mode === 'encode'" class="mt-4 space-y-3">
          <div>
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('security.htmlEntity.style') }}
            </span>
            <SegmentedControl v-model="style" :options="styleOptions" />
          </div>
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <ToggleSwitch v-model="specialOnly" />
              {{ t('security.htmlEntity.specialOnly') }}
            </label>
            <label
              v-if="style === 'hex'"
              class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
            >
              <ToggleSwitch v-model="uppercase" />
              {{ t('security.htmlEntity.uppercase') }}
            </label>
          </div>
        </div>

        <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
          {{
            mode === 'encode'
              ? t('security.htmlEntity.hintEncode')
              : t('security.htmlEntity.hintDecode')
          }}
        </p>
      </section>

      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <CodeXml :size="17" />
            {{
              mode === 'encode'
                ? t('security.htmlEntity.encoded')
                : t('security.htmlEntity.decoded')
            }}
          </h3>
          <CopyButton
            :active="copiedKey === 'result'"
            :disabled="!resultText"
            @copy="copy('result', resultText)"
          />
        </div>

        <div
          v-if="resultText"
          class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <pre
            class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
            :class="mode === 'encode' ? 'font-mono' : 'font-sans'"
            >{{ resultText }}</pre>
        </div>
        <div
          v-else
          class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <CodeXml :size="30" />
        </div>

        <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
      </section>
    </div>
  </div>
</template>
