<script setup lang="ts">
import { computed, ref } from 'vue'
import { Banknote, Type } from 'lucide-vue-next'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import { formatAmountLower, toRmbUpper } from '@/utils/digital/rmb'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const amount = ref('1234.56')

const result = computed(() => toRmbUpper(amount.value))
const upperText = computed(() => (result.value.error ? '' : result.value.text))
const lowerText = computed(() => formatAmountLower(amount.value))

const errorText = computed(() => {
  switch (result.value.error) {
    case 'format':
      return t('digital.rmb.invalid')
    case 'precision':
      return t('digital.rmb.precision')
    case 'tooLarge':
      return t('digital.rmb.tooLarge')
    default:
      return ''
  }
})

function copyUpper() {
  if (upperText.value) void copy('upper', upperText.value)
}
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <Banknote :size="17" />
        {{ t('digital.common.input') }}
      </h3>

      <label class="mt-3 block">
        <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('digital.rmb.amount') }}
        </span>
        <div class="relative">
          <span
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-gray-500 dark:text-gray-400"
          >
            ¥
          </span>
          <input
            v-model="amount"
            type="text"
            inputmode="decimal"
            spellcheck="false"
            :placeholder="t('digital.rmb.placeholder')"
            class="w-full rounded-md border border-gray-300 bg-white py-2 pr-3 pl-7 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </div>
      </label>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('digital.rmb.hint') }}</p>
    </section>

    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <Type :size="17" />
        {{ t('digital.common.result') }}
      </h3>

      <div class="mt-3 flex items-start gap-3">
        <div class="min-w-0 flex-1">
          <p
            v-if="upperText"
            class="text-2xl font-semibold tracking-wide break-all text-gray-900 dark:text-gray-100"
          >
            {{ upperText }}
          </p>
          <div
            v-else
            class="rounded-md border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400"
          >
            {{ t('digital.common.empty') }}
          </div>
        </div>
        <CopyButton :active="copiedKey === 'upper'" :disabled="!upperText" @copy="copyUpper" />
      </div>

      <div
        v-if="lowerText"
        class="mt-4 flex flex-wrap items-baseline gap-2 border-t border-gray-100 pt-3 dark:border-gray-800"
      >
        <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('digital.rmb.lower') }}</span>
        <span class="font-mono text-sm font-medium text-gray-900 dark:text-gray-100">
          ¥ {{ lowerText }}
        </span>
      </div>
    </section>
  </div>
</template>
