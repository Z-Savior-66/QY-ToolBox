<script setup lang="ts">
import { computed } from 'vue'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import { useI18n } from '@/composables/useI18n'
import type { StitchSettings } from '@/types'

const props = defineProps<{
  settings: StitchSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<StitchSettings>): void
}>()

const { t } = useI18n()

const DEFAULT_GAP = 0

const directionOptions = computed<
  { value: StitchSettings['direction']; label: string }[]
>(() => [
  { value: 'vertical', label: t('stitch.vertical') },
  { value: 'horizontal', label: t('stitch.horizontal') },
])

const formatOptions = computed(() => [
  { value: 'image/png', label: 'PNG' },
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/webp', label: 'WebP' },
])
const qualityPercent = computed(() => Math.round(props.settings.quality * 100))
const isLossless = computed(() => props.settings.format === 'image/png')

function onFormatChange(value: string | number) {
  emit('update', { format: value as StitchSettings['format'] })
}

function setQuality(value: number) {
  if (!Number.isFinite(value)) return
  emit('update', { quality: Math.max(0.01, Math.min(1, value / 100)) })
}

/** 精确输入：限制 0~100 并强制整数 */
function onGapInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(0, Math.min(100, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  emit('update', { gap: rounded })
}

/** 清空失焦时恢复默认值 */
function onGapBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = String(DEFAULT_GAP)
    emit('update', { gap: DEFAULT_GAP })
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('stitch.title') }}
    </h2>

    <div class="grid gap-5 sm:grid-cols-2">
      <!-- 拼接方向 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('stitch.direction') }}
        </label>
        <div class="flex h-[38px] items-center">
          <SegmentedControl
            :model-value="props.settings.direction"
            :options="directionOptions"
            :disabled="disabled"
            @update:model-value="(direction) => emit('update', { direction })"
          />
        </div>
      </div>

      <!-- 间距 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('stitch.gap') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="props.settings.gap"
                type="number"
                min="0"
                max="100"
                step="1"
                :disabled="disabled"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onGapInput"
                @blur="onGapBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">px</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="props.settings.gap"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="disabled"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="emit('update', { gap: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>
      </div>

      <!-- 背景色 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('stitch.background') }}
        </label>
        <ColorPickerField
          :model-value="props.settings.background"
          :disabled="disabled"
          @update:model-value="emit('update', { background: $event })"
        />
      </div>

      <!-- 输出格式 -->
      <div>
        <label
          for="stitch-format"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('stitch.format') }}
        </label>
        <SelectField
          id="stitch-format"
          :model-value="props.settings.format"
          :options="formatOptions"
          :disabled="disabled"
          @update:model-value="onFormatChange"
        />
      </div>

      <!-- 压缩质量 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('stitch.quality') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="qualityPercent"
                type="number"
                min="1"
                max="100"
                step="1"
                :disabled="disabled || isLossless"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="setQuality(Number(($event.target as HTMLInputElement).value))"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="qualityPercent"
            type="range"
            min="1"
            max="100"
            step="1"
            :disabled="disabled || isLossless"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="setQuality(Number(($event.target as HTMLInputElement).value))"
          />
        </div>
        <p v-if="isLossless" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('stitch.losslessPng') }}
        </p>
      </div>
    </div>
  </section>
</template>
