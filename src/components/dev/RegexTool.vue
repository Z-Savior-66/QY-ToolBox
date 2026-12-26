<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '@/composables/useI18n'
import { runRegex, type RegexResult } from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'
const { t } = useI18n()

const pattern = ref('')
const testText = ref('')
const flags = ref({ i: false, m: false, s: false, u: false })

const flagsString = computed(
  () =>
    `${flags.value.i ? 'i' : ''}${flags.value.m ? 'm' : ''}${flags.value.s ? 's' : ''}${
      flags.value.u ? 'u' : ''
    }`,
)

interface RegexState {
  result: RegexResult | null
  error: string
}

const state = computed<RegexState>(() => {
  if (!pattern.value) return { result: null, error: '' }
  try {
    return { result: runRegex(pattern.value, flagsString.value, testText.value), error: '' }
  } catch (error) {
    return { result: null, error: error instanceof Error ? error.message : String(error) }
  }
})

interface Segment {
  text: string
  match: boolean
}

const segments = computed<Segment[]>(() => {
  const result = state.value.result
  const text = testText.value
  if (!result || !text) return [{ text, match: false }]
  const parts: Segment[] = []
  let cursor = 0
  for (const match of result.matches) {
    if (match.text.length === 0) continue
    if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index), match: false })
    parts.push({ text: match.text, match: true })
    cursor = match.index + match.text.length
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false })
  return parts
})

const flagOptions = [
  { key: 'i' as const, label: 'i' },
  { key: 'm' as const, label: 'm' },
  { key: 's' as const, label: 's' },
  { key: 'u' as const, label: 'u' },
]
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end gap-3">
      <label class="min-w-[240px] flex-1">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.pattern') }}
        </span>
        <input
          v-model="pattern"
          type="text"
          spellcheck="false"
          placeholder="(\\w+)@(\\w+\\.\\w+)"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        />
      </label>
      <div>
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.flags') }}
        </span>
        <div class="flex gap-1">
          <button
            v-for="option in flagOptions"
            :key="option.key"
            type="button"
            :aria-pressed="flags[option.key]"
            class="h-[38px] w-9 rounded-md border font-mono text-sm transition"
            :class="
              flags[option.key]
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                : 'border-gray-300 text-gray-500 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800'
            "
            @click="flags[option.key] = !flags[option.key]"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
    </div>

    <p v-if="state.error" class="font-mono text-sm text-red-700 dark:text-red-400">
      {{ state.error }}
    </p>

    <label class="block">
      <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('dev.testText') }}
      </span>
      <textarea
        v-model="testText"
        rows="5"
        spellcheck="false"
        placeholder="hello@example.com"
        class="w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      ></textarea>
    </label>

    <div v-if="state.result && testText" class="space-y-3">
      <div class="flex items-baseline justify-between gap-3">
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.matchCount', { n: state.result.matches.length }) }}
        </p>
        <p v-if="state.result.truncated" class="text-xs text-amber-600 dark:text-amber-400">
          {{ t('dev.matchLimit') }}
        </p>
      </div>

      <pre
        v-if="state.result.matches.length"
        class="scrollbar-thin max-h-[220px] overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-sm whitespace-pre-wrap break-all text-gray-700 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-300"
      ><span v-for="(segment, index) in segments" :key="index" :class="segment.match ? 'rounded-sm bg-amber-200 text-gray-900 dark:bg-amber-500/40 dark:text-amber-100' : ''">{{ segment.text }}</span></pre>

      <ul v-if="state.result.matches.length" class="scrollbar-thin max-h-[260px] space-y-1.5 overflow-auto">
        <li
          v-for="(match, index) in state.result.matches"
          :key="`${match.index}-${index}`"
          class="rounded-md border border-gray-200 px-3 py-2 text-xs dark:border-gray-800"
        >
          <div class="flex items-baseline gap-2">
            <span class="shrink-0 font-medium text-gray-400 dark:text-gray-500">#{{ index + 1 }}</span>
            <span class="shrink-0 text-gray-500 dark:text-gray-400">
              {{ t('dev.matchIndex', { n: match.index }) }}
            </span>
            <code class="truncate font-mono text-gray-800 dark:text-gray-200">{{ match.text || '∅' }}</code>
          </div>
          <div v-if="match.groups.length" class="mt-1 flex flex-wrap gap-1.5">
            <span
              v-for="(group, groupIndex) in match.groups"
              :key="groupIndex"
              class="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              ${{ groupIndex + 1 }}: {{ group || '∅' }}
            </span>
          </div>
        </li>
      </ul>

      <p v-else class="text-sm text-gray-500 dark:text-gray-400">{{ t('dev.noMatch') }}</p>
    </div>
  </div>
</template>
