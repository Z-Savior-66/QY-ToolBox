<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, EyeOff, LoaderCircle } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { computeHmac, type HmacAlgorithm, type HmacResult } from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'
const { t } = useI18n()

const message = ref('')
const key = ref('')
const algorithm = ref<HmacAlgorithm>('sha256')
const showKey = ref(false)
const computing = ref(false)
const errorText = ref('')
const result = ref<HmacResult | null>(null)

const algorithmOptions = [
  { value: 'sha256', label: 'SHA-256' },
  { value: 'sha512', label: 'SHA-512' },
  { value: 'sha1', label: 'SHA-1' },
]

const canCompute = computed(() => key.value.length > 0 && !computing.value)

async function compute() {
  if (computing.value) return
  if (!key.value) {
    errorText.value = t('dev.keyRequired')
    return
  }
  computing.value = true
  errorText.value = ''
  result.value = null
  try {
    result.value = await computeHmac(message.value, key.value, algorithm.value)
  } catch {
    errorText.value = t('dev.signFailed')
  } finally {
    computing.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <label class="block">
      <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('dev.message') }}
      </span>
      <textarea
        v-model="message"
        rows="4"
        spellcheck="false"
        class="w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      ></textarea>
    </label>

    <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.key') }}
        </span>
        <div class="relative">
          <input
            v-model="key"
            :type="showKey ? 'text' : 'password'"
            spellcheck="false"
            autocomplete="off"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 pr-9 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
          <button
            type="button"
            class="absolute top-1/2 right-1 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
            :aria-label="showKey ? t('dev.hideKey') : t('dev.showKey')"
            :title="showKey ? t('dev.hideKey') : t('dev.showKey')"
            @click="showKey = !showKey"
          >
            <EyeOff v-if="showKey" :size="15" />
            <Eye v-else :size="15" />
          </button>
        </div>
      </label>
      <div>
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.algorithm') }}
        </span>
        <SelectField
          :model-value="algorithm"
          :options="algorithmOptions"
          @update:model-value="algorithm = $event as HmacAlgorithm"
        />
      </div>
    </div>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <div class="flex flex-wrap items-start justify-between gap-3">
      <button
        type="button"
        :disabled="!canCompute"
        class="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        @click="compute"
      >
        <LoaderCircle v-if="computing" :size="14" class="animate-spin" />
        {{ t('dev.sign') }}
      </button>
    </div>

    <dl v-if="result" class="space-y-2">
      <div class="rounded-md border border-gray-200 p-3 dark:border-gray-800">
        <dt class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400">
            {{ t('dev.hex') }}
          </span>
          <CopyButton :value="result.hex" />
        </dt>
        <dd class="mt-1 font-mono text-xs break-all text-gray-800 dark:text-gray-200">
          {{ result.hex }}
        </dd>
      </div>
      <div class="rounded-md border border-gray-200 p-3 dark:border-gray-800">
        <dt class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400">
            {{ t('dev.base64') }}
          </span>
          <CopyButton :value="result.base64" />
        </dt>
        <dd class="mt-1 font-mono text-xs break-all text-gray-800 dark:text-gray-200">
          {{ result.base64 }}
        </dd>
      </div>
    </dl>
  </div>
</template>
