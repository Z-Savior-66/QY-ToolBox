<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { FileCode2, Terminal } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  CurlError,
  generateCurlCode,
  parseCurl,
  type CurlRequest,
  type CurlTarget,
} from '@/utils/dev/curl'

const { t } = useI18n()

const input = ref('')
const target = ref<CurlTarget>('fetch')
const request = ref<CurlRequest | null>(null)
const result = ref('')
const errorText = ref('')
let timer: number | undefined

const targetOptions = computed(() => [
  { value: 'fetch', label: t('dev.curl.fetch') },
  { value: 'axios', label: t('dev.curl.axios') },
  { value: 'python', label: t('dev.curl.python') },
  { value: 'go', label: t('dev.curl.go') },
  { value: 'php', label: t('dev.curl.php') },
])

const summary = computed(() => {
  if (!request.value) return ''
  try {
    const url = new URL(request.value.url)
    return `${url.host}${url.pathname}`
  } catch {
    return request.value.url
  }
})

function update() {
  const command = input.value.trim()
  if (!command) {
    request.value = null
    result.value = ''
    errorText.value = ''
    return
  }
  try {
    const parsed = parseCurl(command)
    request.value = parsed
    result.value = generateCurlCode(parsed, target.value)
    errorText.value = ''
  } catch (error) {
    request.value = null
    result.value = ''
    if (error instanceof CurlError) {
      errorText.value =
        error.code === 'file'
          ? t('dev.curl.fileBody')
          : error.code === 'urlMissing'
            ? t('dev.curl.urlMissing')
            : t('dev.curl.invalid')
    } else {
      errorText.value = t('dev.curl.invalid')
    }
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(update, 150)
}

watch([input, target], schedule)

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
})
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
          <Terminal :size="17" />
          {{ t('dev.curl.input') }}
        </h3>
      </div>

      <label class="mt-3 block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.curl.target') }}
        </span>
        <SelectField v-model="target" :options="targetOptions" />
      </label>

      <textarea
        v-model="input"
        spellcheck="false"
        rows="12"
        :placeholder="t('dev.curl.inputPlaceholder')"
        class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed break-all text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      ></textarea>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('dev.curl.hint') }}</p>
    </section>

    <section
      class="flex min-h-[320px] flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <h3
            class="inline-flex shrink-0 items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <FileCode2 :size="17" />
            {{ t('dev.curl.output') }}
          </h3>
          <span
            v-if="request"
            class="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
          >
            {{ request.method }}
          </span>
          <span v-if="summary" class="truncate font-mono text-[11px] text-gray-500 dark:text-gray-400">
            {{ summary }}
          </span>
        </div>
        <CopyButton v-if="result" :value="result" />
      </div>

      <pre
        v-if="result"
        class="scrollbar-none mt-3 max-h-[520px] min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-200"
        >{{ result }}</pre>
      <div
        v-else
        class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <FileCode2 :size="30" />
        <p class="text-sm">{{ t('dev.curl.empty') }}</p>
      </div>
    </section>
  </div>
</template>
