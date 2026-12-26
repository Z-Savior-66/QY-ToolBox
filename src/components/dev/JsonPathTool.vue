<script setup lang="ts">
import { computed, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, SearchCode, Sparkles, Trash2 } from 'lucide-vue-next'
import CopyButton from '@/components/dev/CopyButton.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { parseJsonText } from '@/utils/dev/jsonDiff'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  JSONPATH_SAMPLE_DATA,
  JSONPATH_SAMPLE_EXPRESSION,
  queryJsonPath,
  stringifyJsonPathResults,
  type JsonPathMatch,
} from '@/utils/dev/jsonPath'

const MAX_VISIBLE_MATCHES = 200

const { t } = useI18n()

const jsonInput = ref('')
const expression = ref('')

const hasJson = computed(() => jsonInput.value.trim().length > 0)
const hasExpression = computed(() => expression.value.trim().length > 0)
const parsed = computed(() => parseJsonText(jsonInput.value))

const jsonError = computed(() => {
  if (!hasJson.value) return ''
  const result = parsed.value
  if (result.ok) return ''
  if (result.line && result.column) {
    return t('dev.jsonPath.invalidJsonAt', {
      msg: result.message,
      line: result.line,
      column: result.column,
    })
  }
  return t('dev.jsonPath.invalidJson', { msg: result.message })
})

const queryState = computed<{ matches: JsonPathMatch[]; error: string }>(() => {
  if (!hasJson.value || !hasExpression.value || !parsed.value.ok) {
    return { matches: [], error: '' }
  }
  try {
    return { matches: queryJsonPath(parsed.value.value, expression.value), error: '' }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { matches: [], error: t('dev.jsonPath.invalidPath', { msg: message }) }
  }
})

const matches = computed(() => queryState.value.matches)
const visibleMatches = computed(() => matches.value.slice(0, MAX_VISIBLE_MATCHES))
const exportText = computed(() => stringifyJsonPathResults(matches.value))

function formatValue(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function loadSample() {
  jsonInput.value = JSON.stringify(JSONPATH_SAMPLE_DATA, null, 2)
  expression.value = JSONPATH_SAMPLE_EXPRESSION
}

function clearInputs() {
  jsonInput.value = ''
  expression.value = ''
}

function exportResults() {
  if (!matches.value.length) return
  saveAs(
    new Blob([exportText.value], { type: 'application/json;charset=utf-8' }),
    'jsonpath-result.json',
  )
}

const handoffMeta: HandoffMeta = { kind: 'json', count: 1 }

function buildHandoff(): HandoffInit {
  if (!matches.value.length) throw new Error('没有可发送的结果')
  return { kind: 'json', text: exportText.value, name: 'jsonpath-result.json' }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('dev.jsonPath.hint') }}</p>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :disabled="!hasJson && !hasExpression"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="clearInputs"
        >
          <Trash2 :size="14" />
          {{ t('dev.jsonPath.clear') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="loadSample"
        >
          <Sparkles :size="14" />
          {{ t('dev.jsonPath.sample') }}
        </button>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
      >
        <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {{ t('dev.jsonPath.source') }}
        </h3>
        <textarea
          v-model="jsonInput"
          rows="16"
          spellcheck="false"
          :placeholder="t('dev.jsonPath.sourcePlaceholder')"
          class="scrollbar-thin mt-2 min-h-[320px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          :class="jsonError ? 'border-red-400 dark:border-red-500' : ''"
          @focus="selectAllOnFocus"
        ></textarea>
        <p v-if="jsonError" class="mt-1.5 font-mono text-xs break-all text-red-700 dark:text-red-400">
          {{ jsonError }}
        </p>
      </section>

      <section
        class="flex min-w-0 flex-col rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
      >
        <label class="block">
          <span class="mb-1.5 block text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ t('dev.jsonPath.query') }}
          </span>
          <input
            v-model="expression"
            type="text"
            spellcheck="false"
            autocomplete="off"
            :placeholder="t('dev.jsonPath.queryPlaceholder')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            :class="queryState.error ? 'border-red-400 dark:border-red-500' : ''"
            @focus="selectAllOnFocus"
          />
        </label>
        <p
          v-if="queryState.error"
          class="mt-1.5 font-mono text-xs break-all text-red-700 dark:text-red-400"
        >
          {{ queryState.error }}
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400">
            {{ t('dev.jsonPath.matches', { n: matches.length }) }}
          </span>
          <div v-if="matches.length" class="flex items-center gap-1">
            <HandoffMenu
              source="dev/jsonPath"
              :meta="handoffMeta"
              :build="buildHandoff"
              compact
            />
            <CopyButton :value="exportText" :label="t('dev.jsonPath.copy')" />
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-gray-600 transition hover:bg-gray-200 hover:text-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100"
              @click="exportResults"
            >
              <Download :size="14" />
              {{ t('dev.jsonPath.download') }}
            </button>
          </div>
        </div>

        <div
          v-if="!hasJson || !hasExpression || !parsed.ok"
          class="mt-3 flex min-h-[280px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <SearchCode :size="30" />
          <p class="text-sm">{{ t('dev.jsonPath.empty') }}</p>
        </div>

        <div
          v-else-if="!queryState.error && !matches.length"
          class="mt-3 flex min-h-[280px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <SearchCode :size="30" />
          <p class="text-sm">{{ t('dev.jsonPath.noMatch') }}</p>
        </div>

        <template v-else-if="!queryState.error">
          <p v-if="matches.length > MAX_VISIBLE_MATCHES" class="mt-2 text-xs text-amber-700 dark:text-amber-400">
            {{ t('dev.jsonPath.showing', { shown: MAX_VISIBLE_MATCHES, total: matches.length }) }}
          </p>
          <ul class="scrollbar-thin mt-2 max-h-[460px] flex-1 space-y-2 overflow-auto pr-1">
            <li
              v-for="(match, index) in visibleMatches"
              :key="`${match.path}-${index}`"
              class="rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
            >
              <div class="flex items-start gap-2">
                <span
                  class="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-indigo-50 px-1 font-mono text-[11px] font-medium text-indigo-700 tabular-nums dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  {{ index + 1 }}
                </span>
                <code
                  class="min-w-0 flex-1 font-mono text-xs leading-5 break-all text-gray-700 select-all dark:text-gray-300"
                  >{{ match.path }}</code
                >
              </div>
              <pre
                class="scrollbar-thin mt-1.5 max-h-52 overflow-auto rounded bg-gray-50 p-2 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-gray-800 select-all dark:bg-gray-800/50 dark:text-gray-200"
              >{{ formatValue(match.value) }}</pre>
            </li>
          </ul>
        </template>

        <div v-else class="min-h-[280px] flex-1"></div>
      </section>
    </div>
  </div>
</template>
