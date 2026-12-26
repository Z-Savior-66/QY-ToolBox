<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeftRight, CheckCircle2, FileDiff, Sparkles, Trash2 } from 'lucide-vue-next'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import {
  diffJson,
  parseJsonText,
  type JsonDiffChange,
  type JsonDiffKind,
  type JsonParseResult,
} from '@/utils/dev/jsonDiff'
import { selectAllOnFocus } from '@/utils/office/common'
const MAX_CHANGES = 2000

const SAMPLE_LEFT = JSON.stringify(
  {
    name: '清砚工具箱',
    version: '1.0.0',
    features: ['JSON 对比', 'JSONPath 查询', 'Mermaid 图表'],
    config: { theme: 'light', maxSize: 10, experimental: true },
    legacy: true,
  },
  null,
  2,
)
const SAMPLE_RIGHT = JSON.stringify(
  {
    config: { theme: 'dark', maxSize: 20, experimental: false },
    version: '1.1.0',
    name: '清砚工具箱',
    features: ['JSON 对比', 'JSONPath 查询', 'Mermaid 图表', 'HTML 实体'],
    author: 'Qingyan',
  },
  null,
  2,
)

const { t } = useI18n()

const leftInput = ref('')
const rightInput = ref('')
const ignoreKeyOrder = ref(true)

const hasLeft = computed(() => leftInput.value.trim().length > 0)
const hasRight = computed(() => rightInput.value.trim().length > 0)

const leftParsed = computed(() => parseJsonText(leftInput.value))
const rightParsed = computed(() => parseJsonText(rightInput.value))

function formatParseError(result: JsonParseResult): string {
  if (result.ok || result.empty) return ''
  if (result.line && result.column) {
    return t('dev.jsonDiff.errorAt', { msg: result.message, line: result.line, column: result.column })
  }
  return t('dev.jsonDiff.invalid', { msg: result.message })
}

const leftError = computed(() => (hasLeft.value ? formatParseError(leftParsed.value) : ''))
const rightError = computed(() => (hasRight.value ? formatParseError(rightParsed.value) : ''))

const diff = computed(() => {
  if (!hasLeft.value || !hasRight.value) return null
  if (!leftParsed.value.ok || !rightParsed.value.ok) return null
  return diffJson(leftParsed.value.value, rightParsed.value.value, {
    ignoreKeyOrder: ignoreKeyOrder.value,
    maxChanges: MAX_CHANGES,
  })
})

const KIND_META: Record<
  JsonDiffKind,
  { labelKey: string; symbol: string; badge: string; dot: string }
> = {
  added: {
    labelKey: 'dev.jsonDiff.added',
    symbol: '+',
    badge: 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300',
    dot: 'bg-green-600 dark:bg-green-400',
  },
  removed: {
    labelKey: 'dev.jsonDiff.removed',
    symbol: '−',
    badge: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    dot: 'bg-red-600 dark:bg-red-400',
  },
  changed: {
    labelKey: 'dev.jsonDiff.changed',
    symbol: '~',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    dot: 'bg-amber-600 dark:bg-amber-400',
  },
  typeChanged: {
    labelKey: 'dev.jsonDiff.typeChanged',
    symbol: '⇄',
    badge: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
    dot: 'bg-purple-600 dark:bg-purple-400',
  },
  reordered: {
    labelKey: 'dev.jsonDiff.reordered',
    symbol: '↕',
    badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    dot: 'bg-sky-600 dark:bg-sky-400',
  },
}

const summaryItems = computed(() => {
  const summary = diff.value?.summary
  if (!summary) return []
  const keys: JsonDiffKind[] = ['added', 'removed', 'changed', 'typeChanged']
  if (summary.reordered > 0) keys.push('reordered')
  return keys.map((kind) => ({
    kind,
    count: summary[kind],
    label: t(KIND_META[kind].labelKey),
    dot: KIND_META[kind].dot,
  }))
})

function hasField(change: JsonDiffChange, field: 'oldValue' | 'newValue'): boolean {
  return Object.prototype.hasOwnProperty.call(change, field)
}

function displayValue(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function swapInputs() {
  const temp = leftInput.value
  leftInput.value = rightInput.value
  rightInput.value = temp
}

function loadSample() {
  leftInput.value = SAMPLE_LEFT
  rightInput.value = SAMPLE_RIGHT
  ignoreKeyOrder.value = true
}

function clearInputs() {
  leftInput.value = ''
  rightInput.value = ''
}

useHandoffTarget('dev/jsonDiff', (payload) => {
  const text = payload.text ?? ''
  if (!text) return
  if (!leftInput.value.trim()) leftInput.value = text
  else rightInput.value = text
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <ToggleSwitch v-model="ignoreKeyOrder" />
        {{ t('dev.jsonDiff.ignoreKeyOrder') }}
      </label>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          :disabled="!hasLeft && !hasRight"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="clearInputs"
        >
          <Trash2 :size="14" />
          {{ t('dev.jsonDiff.clear') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="loadSample"
        >
          <Sparkles :size="14" />
          {{ t('dev.jsonDiff.sample') }}
        </button>
        <button
          type="button"
          :disabled="!hasLeft && !hasRight"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          @click="swapInputs"
        >
          <ArrowLeftRight :size="14" />
          {{ t('dev.jsonDiff.swap') }}
        </button>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.jsonDiff.left') }}
        </span>
        <textarea
          v-model="leftInput"
          rows="12"
          spellcheck="false"
          :placeholder="t('dev.jsonDiff.leftPlaceholder')"
          class="scrollbar-thin w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          :class="leftError ? 'border-red-400 dark:border-red-500' : ''"
          @focus="selectAllOnFocus"
        ></textarea>
        <p
          v-if="leftError"
          class="mt-1.5 font-mono text-xs break-all text-red-700 dark:text-red-400"
        >
          {{ leftError }}
        </p>
      </label>

      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.jsonDiff.right') }}
        </span>
        <textarea
          v-model="rightInput"
          rows="12"
          spellcheck="false"
          :placeholder="t('dev.jsonDiff.rightPlaceholder')"
          class="scrollbar-thin w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          :class="rightError ? 'border-red-400 dark:border-red-500' : ''"
          @focus="selectAllOnFocus"
        ></textarea>
        <p
          v-if="rightError"
          class="mt-1.5 font-mono text-xs break-all text-red-700 dark:text-red-400"
        >
          {{ rightError }}
        </p>
      </label>
    </div>

    <section
      class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
    >
      <div
        v-if="!diff"
        class="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 py-10 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <FileDiff :size="30" />
        <p class="text-sm">{{ t('dev.jsonDiff.empty') }}</p>
      </div>

      <template v-else>
        <div
          v-if="diff.identical"
          class="flex items-center gap-2 rounded-md bg-green-50 px-3 py-2.5 text-sm font-medium text-green-700 dark:bg-green-950/40 dark:text-green-300"
        >
          <CheckCircle2 :size="18" class="shrink-0" />
          {{ t('dev.jsonDiff.identical') }}
        </div>

        <template v-else>
          <div class="flex flex-wrap items-stretch gap-2">
            <div
              v-for="item in summaryItems"
              :key="item.kind"
              class="flex min-w-[92px] flex-1 items-center gap-2 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
            >
              <span class="h-2 w-2 shrink-0 rounded-full" :class="item.dot"></span>
              <span class="text-xs text-gray-500 dark:text-gray-400">{{ item.label }}</span>
              <span class="ml-auto text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                {{ item.count }}
              </span>
            </div>
          </div>

          <p
            v-if="diff.truncated"
            class="mt-3 text-xs text-amber-700 dark:text-amber-400"
          >
            {{ t('dev.jsonDiff.truncated', { n: diff.changes.length }) }}
          </p>

          <ul class="scrollbar-thin mt-3 max-h-[460px] space-y-2 overflow-auto pr-1">
            <li
              v-for="(change, index) in diff.changes"
              :key="`${change.path}-${change.kind}-${index}`"
              class="rounded-md border border-gray-200 px-3 py-2.5 dark:border-gray-800"
            >
              <div class="flex items-start gap-2">
                <span
                  class="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] leading-4 font-semibold"
                  :class="KIND_META[change.kind].badge"
                >
                  <span aria-hidden="true">{{ KIND_META[change.kind].symbol }}</span>
                  {{ t(KIND_META[change.kind].labelKey) }}
                </span>
                <code
                  class="min-w-0 flex-1 font-mono text-xs leading-5 break-all text-gray-800 select-all dark:text-gray-200"
                  >{{ change.path }}</code
                >
              </div>

              <div
                v-if="change.kind === 'reordered'"
                class="mt-2 grid gap-1.5 text-xs sm:grid-cols-2"
              >
                <div class="rounded bg-red-50/70 px-2 py-1.5 dark:bg-red-950/30">
                  <span class="block text-[11px] text-red-600 dark:text-red-400">
                    {{ t('dev.jsonDiff.oldOrder') }}
                  </span>
                  <code class="font-mono break-all text-red-800 dark:text-red-300">{{
                    displayValue(change.oldValue)
                  }}</code>
                </div>
                <div class="rounded bg-green-50/70 px-2 py-1.5 dark:bg-green-950/30">
                  <span class="block text-[11px] text-green-700 dark:text-green-400">
                    {{ t('dev.jsonDiff.newOrder') }}
                  </span>
                  <code class="font-mono break-all text-green-800 dark:text-green-300">{{
                    displayValue(change.newValue)
                  }}</code>
                </div>
              </div>

              <div v-else class="mt-2 grid gap-1.5 text-xs sm:grid-cols-2">
                <div
                  v-if="hasField(change, 'oldValue')"
                  class="rounded bg-red-50/70 px-2 py-1.5 dark:bg-red-950/30"
                >
                  <span class="block text-[11px] text-red-600 dark:text-red-400">
                    {{ t('dev.jsonDiff.oldValue') }}
                  </span>
                  <pre
                    class="max-h-36 overflow-auto font-mono leading-5 break-all whitespace-pre-wrap text-red-800 dark:text-red-300"
                  >{{ displayValue(change.oldValue) }}</pre>
                </div>
                <div
                  v-if="hasField(change, 'newValue')"
                  class="rounded bg-green-50/70 px-2 py-1.5 dark:bg-green-950/30"
                >
                  <span class="block text-[11px] text-green-700 dark:text-green-400">
                    {{ t('dev.jsonDiff.newValue') }}
                  </span>
                  <pre
                    class="max-h-36 overflow-auto font-mono leading-5 break-all whitespace-pre-wrap text-green-800 dark:text-green-300"
                  >{{ displayValue(change.newValue) }}</pre>
                </div>
              </div>
            </li>
          </ul>
        </template>
      </template>
    </section>

    <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('dev.jsonDiff.hint') }}</p>
  </div>
</template>
