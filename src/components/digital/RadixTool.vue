<script setup lang="ts">
import { computed, ref } from 'vue'
import { Binary } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import { convertRadix } from '@/utils/digital/radix'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const COMMON_BASES = [2, 8, 10, 16, 36]

const input = ref('255')
const fromBase = ref('10')
const customBase = ref('36')
const uppercase = ref(false)

const fromBaseNumber = computed(() => Number(fromBase.value))

const baseOptions = computed(() =>
  Array.from({ length: 35 }, (_, index) => {
    const base = index + 2
    return { value: String(base), label: t('digital.radix.base', { n: base }) }
  }),
)

const results = computed(() =>
  COMMON_BASES.map((base) => {
    const conversion = convertRadix(input.value, fromBaseNumber.value, base)
    const value = uppercase.value ? conversion.value.toUpperCase() : conversion.value
    return { base, value, issue: conversion.issue, invalidChar: conversion.invalidChar }
  }),
)

const customResult = computed(() => {
  const conversion = convertRadix(input.value, fromBaseNumber.value, Number(customBase.value))
  return {
    value: uppercase.value ? conversion.value.toUpperCase() : conversion.value,
    issue: conversion.issue,
  }
})

const issue = computed(() => results.value[0]?.issue ?? null)
const invalidChar = computed(() => results.value[0]?.invalidChar)
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3
        class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
      >
        <Binary :size="17" />
        {{ t('digital.common.input') }}
      </h3>

      <div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_170px]">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.radix.input') }}
          </span>
          <input
            v-model="input"
            type="text"
            spellcheck="false"
            :placeholder="t('digital.radix.placeholder')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('digital.radix.fromBase') }}
          </span>
          <SelectField v-model="fromBase" :options="baseOptions" />
        </label>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="uppercase" />
          {{ t('digital.radix.uppercase') }}
        </label>
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('digital.radix.hint') }}</p>
      </div>

      <p v-if="issue === 'invalidChar'" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ t('digital.radix.invalidChar', { char: invalidChar ?? '', base: fromBaseNumber }) }}
      </p>
      <p v-else-if="issue === 'empty'" class="mt-3 text-sm text-gray-500 dark:text-gray-400">
        {{ t('digital.radix.empty') }}
      </p>
    </section>

    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('digital.radix.results') }}
      </h3>

      <div class="mt-4 grid gap-2 sm:grid-cols-2">
        <div
          v-for="row in results"
          :key="row.base"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.radix.base', { n: row.base }) }}
            </p>
            <p class="mt-0.5 font-mono text-sm break-all text-gray-900 dark:text-gray-100">
              {{ row.value || '—' }}
            </p>
          </div>
          <CopyButton
            :active="copiedKey === `base-${row.base}`"
            :disabled="!row.value"
            @copy="copy(`base-${row.base}`, row.value)"
          />
        </div>
      </div>

      <div class="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
        <div class="grid items-end gap-3 sm:grid-cols-[170px_minmax(0,1fr)]">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('digital.radix.custom') }}
            </span>
            <SelectField v-model="customBase" :options="baseOptions" />
          </label>
          <div
            class="flex min-w-0 items-center gap-3 rounded-md bg-gray-50 px-3 py-2 dark:bg-gray-800/60"
          >
            <p class="min-w-0 flex-1 font-mono text-sm break-all text-gray-900 dark:text-gray-100">
              {{ customResult.value || '—' }}
            </p>
            <CopyButton
              :active="copiedKey === 'custom'"
              :disabled="!customResult.value"
              @copy="copy('custom', customResult.value)"
            />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
