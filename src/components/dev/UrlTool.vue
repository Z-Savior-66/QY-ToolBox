<script setup lang="ts">
import { computed, ref } from 'vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { selectAllOnFocus } from '@/utils/office/common'
const { t } = useI18n()

const input = ref('')

interface UrlPart {
  label: string
  value: string
}

interface ParsedUrl {
  parts: UrlPart[]
  params: { key: string; value: string }[]
}

const parsed = computed<ParsedUrl | null>(() => {
  const raw = input.value.trim()
  if (!raw) return null
  try {
    const url = new URL(/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(raw) ? raw : `https://${raw}`)
    const parts: UrlPart[] = [
      { label: 'origin', value: url.origin },
      { label: 'protocol', value: url.protocol },
      { label: 'host', value: url.host },
    ]
    if (url.port) parts.push({ label: 'port', value: url.port })
    parts.push({ label: 'pathname', value: url.pathname })
    if (url.hash) parts.push({ label: 'hash', value: url.hash })
    return {
      parts,
      params: Array.from(url.searchParams.entries()).map(([key, value]) => ({ key, value })),
    }
  } catch {
    return null
  }
})

const invalid = computed(() => input.value.trim().length > 0 && !parsed.value)
</script>

<template>
  <div class="space-y-4">
    <label class="block">
      <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('dev.urlInput') }}
      </span>
      <input
        v-model="input"
        type="text"
        spellcheck="false"
        placeholder="https://example.com/path?name=value"
        class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      />
    </label>

    <p v-if="invalid" class="text-sm text-red-700 dark:text-red-400">{{ t('dev.urlInvalid') }}</p>

    <template v-if="parsed">
      <dl class="space-y-1.5">
        <div
          v-for="part in parsed.parts"
          :key="part.label"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-1.5 dark:border-gray-800"
        >
          <dt class="w-20 shrink-0 font-mono text-xs text-gray-500 dark:text-gray-400">
            {{ part.label }}
          </dt>
          <dd class="min-w-0 flex-1 truncate font-mono text-sm text-gray-800 dark:text-gray-200">
            {{ part.value }}
          </dd>
          <CopyButton :value="part.value" />
        </div>
      </dl>

      <div>
        <p class="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.queryParams') }}
        </p>
        <ul v-if="parsed.params.length" class="space-y-1">
          <li
            v-for="(param, index) in parsed.params"
            :key="`${param.key}-${index}`"
            class="flex items-baseline gap-3 rounded-md border border-gray-200 px-3 py-1.5 dark:border-gray-800"
          >
            <span class="shrink-0 font-mono text-xs text-indigo-600 dark:text-indigo-400">
              {{ param.key }}
            </span>
            <span class="min-w-0 flex-1 truncate font-mono text-sm text-gray-700 dark:text-gray-300">
              {{ param.value }}
            </span>
            <CopyButton :value="param.value" />
          </li>
        </ul>
        <p v-else class="text-sm text-gray-500 dark:text-gray-400">{{ t('dev.noParams') }}</p>
      </div>
    </template>
  </div>
</template>
