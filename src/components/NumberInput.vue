<script setup lang="ts">
import { ChevronDown, ChevronUp } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

const { t } = useI18n()

const props = defineProps<{
  id?: string
  value: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  placeholder?: string
  /** 输入框清空后切走时恢复的默认值 */
  defaultValue?: number
}>()

const emit = defineEmits<{
  (e: 'update:value', value: number): void
}>()

function clamp(v: number) {
  let next = v
  if (props.min !== undefined) next = Math.max(props.min, next)
  if (props.max !== undefined) next = Math.min(props.max, next)
  return next
}

function setValue(v: number) {
  if (!Number.isFinite(v)) return
  emit('update:value', clamp(v))
}

function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  // 空值不更新，交给失焦时恢复默认
  if (el.value.trim() === '') return
  setValue(Number(el.value))
}

function onBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    const fallback = props.defaultValue ?? props.min ?? 1
    el.value = String(fallback)
    emit('update:value', fallback)
  }
}

function stepBy(delta: number) {
  const step = props.step ?? 1
  setValue((Number(props.value) || 0) + delta * step)
}
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      :value="value"
      type="number"
      :min="min"
      :max="max"
      :step="step ?? 1"
      :disabled="disabled"
      :placeholder="placeholder"
      class="w-full rounded-md border border-gray-300 bg-white py-2 pl-2 pr-7 text-center text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      @focus="($event.target as HTMLInputElement).select()"
      @input="onInput"
      @blur="onBlur"
    />
    <!-- 融合在输入框内的步进按钮 -->
    <div
      class="absolute inset-y-0 right-0 flex flex-col overflow-hidden rounded-r-md border-l border-gray-300 dark:border-gray-700"
    >
      <button
        type="button"
        tabindex="-1"
        :disabled="disabled"
        class="flex flex-1 items-center justify-center px-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-600 disabled:opacity-50 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :aria-label="t('number.increase')"
        @click="stepBy(1)"
      >
        <ChevronUp :size="14" />
      </button>
      <button
        type="button"
        tabindex="-1"
        :disabled="disabled"
        class="flex flex-1 items-center justify-center border-t border-gray-300 px-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-600 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :aria-label="t('number.decrease')"
        @click="stepBy(-1)"
      >
        <ChevronDown :size="14" />
      </button>
    </div>
  </div>
</template>
