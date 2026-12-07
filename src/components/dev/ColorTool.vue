<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { convertColor, type ColorConversion } from '@/utils/devTools'

const { t } = useI18n()

const input = ref('#3b82f6')
const result = ref<ColorConversion | null>(null)
const errorText = ref('')

let timer: number | undefined
let token = 0

const rows = computed(() => {
  if (!result.value) return []
  return [
    { label: 'HEX', value: result.value.hex },
    { label: 'RGB', value: result.value.rgb },
    { label: 'HSL', value: result.value.hsl },
  ]
})

const pickerValue = computed(() => {
  if (!result.value) return '#000000'
  return result.value.hex.slice(0, 7)
})

async function update() {
  const current = ++token
  const value = input.value.trim()
  if (!value) {
    result.value = null
    errorText.value = ''
    return
  }
  try {
    const conversion = await convertColor(value)
    if (current !== token) return
    result.value = conversion
    errorText.value = ''
  } catch {
    if (current !== token) return
    result.value = null
    errorText.value = t('dev.colorInvalid')
  }
}

function schedule() {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => void update(), 150)
}

watch(input, schedule)

function onPicker(event: Event) {
  input.value = (event.target as HTMLInputElement).value
}

onMounted(() => {
  void update()
})

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  token++
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-end gap-3">
      <label class="block min-w-0 flex-1">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.colorInput') }}
        </span>
        <input
          v-model="input"
          type="text"
          spellcheck="false"
          placeholder="#3b82f6 / rgb(59 130 246) / hsl(217 91% 60%)"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        />
      </label>
      <input
        type="color"
        :value="pickerValue"
        class="h-[38px] w-14 cursor-pointer rounded-md border border-gray-300 bg-white p-1 dark:border-gray-700 dark:bg-gray-800"
        :aria-label="t('dev.colorInput')"
        @input="onPicker"
      />
    </div>

    <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

    <div v-if="result" class="flex items-center gap-4">
      <span
        class="h-16 w-16 shrink-0 rounded-lg border border-gray-200 dark:border-gray-700"
        :style="{ backgroundColor: result.css }"
      ></span>
      <dl class="min-w-0 flex-1 space-y-1.5">
        <div
          v-for="row in rows"
          :key="row.label"
          class="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-1.5 dark:border-gray-800"
        >
          <dt class="w-10 shrink-0 text-xs font-medium text-gray-500 dark:text-gray-400">
            {{ row.label }}
          </dt>
          <dd class="min-w-0 flex-1 truncate font-mono text-sm text-gray-800 dark:text-gray-200">
            {{ row.value }}
          </dd>
          <CopyButton :value="row.value" />
        </div>
      </dl>
    </div>
  </div>
</template>
