<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Download, Languages, Type } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { downloadBlob, readFileText, selectAllOnFocus } from '@/utils/office/common'
import { convertToPinyin, type PinyinMode } from '@/utils/office/pinyin'

const { t } = useI18n()

const mode = ref<PinyinMode>('tone')
const input = ref('')
const output = ref('')
let timer: number | undefined
let token = 0

const modeOptions = computed(() => [
  { value: 'tone' as const, label: t('office.pinyin.tone') },
  { value: 'number' as const, label: t('office.pinyin.number') },
  { value: 'plain' as const, label: t('office.pinyin.plain') },
  { value: 'first' as const, label: t('office.pinyin.first') },
])

async function run() {
  const current = ++token
  if (!input.value) {
    output.value = ''
    return
  }
  try {
    const value = await convertToPinyin(input.value, mode.value)
    if (current === token) output.value = value
  } catch {
    if (current === token) output.value = ''
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(run, 120)
}

function downloadResult() {
  if (!output.value) return
  downloadBlob(new Blob([output.value], { type: 'text/plain;charset=utf-8' }), '拼音转换.txt')
}

async function addFiles(files: File[]) {
  const file = files[0]
  if (!file) return
  try {
    input.value = (await readFileText(file)).replace(/^﻿/, '')
  } catch {
    // 读取失败时保持现有内容
  }
}

defineExpose({ addFiles })

const handoffMeta = computed<HandoffMeta | null>(() =>
  output.value ? { kind: 'text', count: 1 } : null,
)

function buildHandoff(): HandoffInit {
  if (!output.value) throw new Error('没有可发送的结果')
  return { kind: 'text', text: output.value, name: '拼音转换.txt' }
}

watch([input, mode], schedule)

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  token++
})
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="w-full max-w-md">
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.pinyin.mode') }}
        </p>
        <SegmentedControl v-model="mode" :options="modeOptions" />
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Type :size="17" />
            {{ t('office.pinyin.input') }}
          </h3>
          <button v-if="input" type="button" class="clear-btn" @click="input = ''">
            {{ t('digital.common.clear') }}
          </button>
        </div>
        <textarea
          v-model="input"
          spellcheck="false"
          :placeholder="t('office.pinyin.placeholder')"
          class="scrollbar-none mt-3 min-h-[260px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </section>

      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Languages :size="17" />
            {{ t('office.pinyin.output') }}
          </h3>
          <div class="flex items-center gap-1">
            <HandoffMenu
              v-if="output"
              source="office/pinyin"
              :meta="handoffMeta"
              :build="buildHandoff"
              compact
            />
            <button
              v-if="output"
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              @click="downloadResult"
            >
              <Download :size="14" />
            </button>
            <CopyButton v-if="output" :value="output" />
          </div>
        </div>

        <div
          v-if="output"
          class="scrollbar-none mt-3 min-h-[260px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <p class="font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-gray-800 dark:text-gray-200">
            {{ output }}
          </p>
        </div>
        <div
          v-else
          class="mt-3 flex min-h-[260px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <Languages :size="30" />
          <p class="text-sm">{{ t('office.pinyin.empty') }}</p>
        </div>
      </section>
    </div>
  </div>
</template>
