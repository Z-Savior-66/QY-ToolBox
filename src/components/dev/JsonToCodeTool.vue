<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Braces, FileCode2 } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { generateJsonCode, type CodeTarget } from '@/utils/dev/jsonCode'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

const source = ref('')
const target = ref<CodeTarget>('typescript')
const rootName = ref('Root')
const omitempty = ref(false)
const pointer = ref(false)
const result = ref('')
const errorText = ref('')
let timer: number | undefined

const targetOptions = computed(() => [
  { value: 'typescript' as const, label: 'TypeScript' },
  { value: 'go' as const, label: 'Go' },
])

const sampleJson = `{
  "id": 1,
  "name": "清砚",
  "tags": ["tool", "local"],
  "profile": { "email": "hi@example.com", "active": true }
}`

function generate() {
  const input = source.value.trim()
  if (!input) {
    result.value = ''
    errorText.value = ''
    return
  }
  try {
    result.value = generateJsonCode(input, {
      target: target.value,
      rootName: rootName.value || 'Root',
      omitempty: omitempty.value,
      pointer: pointer.value,
    })
    errorText.value = ''
  } catch (error) {
    result.value = ''
    errorText.value = error instanceof Error ? error.message : String(error)
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(generate, 150)
}

watch([source, target, rootName, omitempty, pointer], schedule)

const handoffMeta = computed<HandoffMeta | null>(() =>
  result.value ? { kind: 'text', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!result.value) throw new Error('没有可发送的结果')
  return {
    kind: 'text',
    text: result.value,
    name: target.value === 'go' ? 'types.go' : 'types.ts',
  }
}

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
          <Braces :size="17" />
          {{ t('dev.jsonCode.input') }}
        </h3>
      </div>

      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.jsonCode.target') }}
          </p>
          <SegmentedControl v-model="target" :options="targetOptions" />
        </div>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.jsonCode.rootName') }}
          </span>
          <input
            v-model="rootName"
            type="text"
            spellcheck="false"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
      </div>

      <textarea
        v-model="source"
        spellcheck="false"
        :placeholder="sampleJson"
        class="scrollbar-none mt-3 min-h-[300px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        @focus="selectAllOnFocus"
      ></textarea>

      <p v-if="errorText" class="mt-3 text-sm break-all text-red-700 dark:text-red-400">
        {{ t('dev.jsonCode.invalid', { msg: errorText }) }}
      </p>

      <div v-if="target === 'go'" class="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="omitempty" />
          {{ t('dev.jsonCode.omitempty') }}
        </label>
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <ToggleSwitch v-model="pointer" />
          {{ t('dev.jsonCode.pointer') }}
        </label>
      </div>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('dev.jsonCode.hint') }}</p>
    </section>

    <section
      class="flex min-h-[320px] flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <FileCode2 :size="17" />
          {{ t('dev.jsonCode.output') }}
        </h3>
        <div v-if="result" class="flex items-center gap-1.5">
          <HandoffMenu
            source="dev/jsonToCode"
            :meta="handoffMeta"
            :build="buildHandoff"
            compact
          />
          <CopyButton :value="result" :label="t('dev.jsonCode.copy')" />
        </div>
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
        <p class="text-sm">{{ t('dev.jsonCode.empty') }}</p>
      </div>
    </section>
  </div>
</template>
