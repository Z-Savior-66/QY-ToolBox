<script setup lang="ts">
import { computed } from 'vue'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import type { GifSettings } from '@/types'

const props = defineProps<{
  settings: GifSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<GifSettings>): void
}>()

const { t } = useI18n()

const DEFAULT_DELAY = 500
const MIN_DELAY = 50
const MAX_DELAY = 2000
const WIDTH_OPTIONS = [0, 800, 640, 480, 320]

const widthOptions = computed(() =>
  WIDTH_OPTIONS.map((width) => ({
    value: width,
    label: width === 0 ? t('gif.widthOriginal') : `${width} px`,
  })),
)

function onWidthChange(value: string | number) {
  emit('update', { width: Number(value) })
}

const colorOptions = computed(() => [
  { value: 256, label: t('gif.colors256') },
  { value: 128, label: t('gif.colors128') },
  { value: 64, label: t('gif.colors64') },
])

function onColorsChange(value: string | number) {
  emit('update', { colors: Number(value) })
}

/** 精确输入：限制 50~2000 毫秒并强制整数 */
function onDelayInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(MIN_DELAY, Math.min(MAX_DELAY, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  emit('update', { delay: rounded })
}

/** 清空失焦时恢复默认值 */
function onDelayBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = String(DEFAULT_DELAY)
    emit('update', { delay: DEFAULT_DELAY })
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex items-center justify-between gap-2">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('gif.title') }}
      </h2>
      <div class="flex shrink-0 items-center gap-2">
        <ToggleSwitch
          :model-value="props.settings.loop"
          :disabled="disabled"
          @update:model-value="emit('update', { loop: $event })"
        />
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('gif.loop') }}
        </span>
      </div>
    </div>

    <div class="grid gap-5 sm:grid-cols-2">
      <!-- 帧间隔 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('gif.delay') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="props.settings.delay"
                type="number"
                :min="MIN_DELAY"
                :max="MAX_DELAY"
                step="50"
                :disabled="disabled"
                class="w-12 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onDelayInput"
                @blur="onDelayBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">ms</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="props.settings.delay"
            type="range"
            :min="MIN_DELAY"
            :max="MAX_DELAY"
            step="50"
            :disabled="disabled"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="emit('update', { delay: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>
      </div>

      <!-- 输出宽度 -->
      <div>
        <label
          for="gif-width"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('gif.width') }}
        </label>
        <SelectField
          id="gif-width"
          :model-value="props.settings.width"
          :options="widthOptions"
          :disabled="disabled"
          @update:model-value="onWidthChange"
        />
      </div>

      <!-- 颜色数 -->
      <div>
        <label
          for="gif-colors"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('gif.colors') }}
        </label>
        <SelectField
          id="gif-colors"
          :model-value="props.settings.colors"
          :options="colorOptions"
          :disabled="disabled"
          @update:model-value="onColorsChange"
        />
      </div>

      <!-- 背景色 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('gif.background') }}
        </label>
        <ColorPickerField
          :model-value="props.settings.background"
          :disabled="disabled"
          @update:model-value="emit('update', { background: $event })"
        />
      </div>

    </div>
  </section>
</template>
