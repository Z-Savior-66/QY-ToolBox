<script setup lang="ts">
import ColorPickerField from '@/components/ColorPickerField.vue'
import { useI18n } from '@/composables/useI18n'
import type { CutoutSettings, ProcessSettings } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<CutoutSettings>): void
}>()

const { t } = useI18n()

interface FieldDef {
  key: 'tolerance' | 'feather'
  labelKey: string
  defaultValue: number
}

const FIELDS: FieldDef[] = [
  { key: 'tolerance', labelKey: 'cutout.tolerance', defaultValue: 20 },
  { key: 'feather', labelKey: 'cutout.feather', defaultValue: 20 },
]

/** 精确输入：限制 0~100 并强制整数 */
function onNumberInput(field: FieldDef, e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(0, Math.min(100, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  emit('update', { [field.key]: rounded })
}

/** 清空失焦时恢复默认值 */
function onNumberBlur(field: FieldDef, e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = String(field.defaultValue)
    emit('update', { [field.key]: field.defaultValue })
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex flex-wrap items-baseline gap-2">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('cutout.title') }}
      </h2>
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('cutout.note') }}</p>
    </div>

    <div class="grid gap-5 sm:grid-cols-2">
      <!-- 背景色 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('cutout.color') }}
        </label>
        <ColorPickerField
          :model-value="props.settings.cutout.color"
          :disabled="disabled"
          @update:model-value="emit('update', { color: $event })"
        />
      </div>

      <!-- 容差 / 边缘平滑 -->
      <div v-for="field in FIELDS" :key="field.key">
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t(field.labelKey) }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="props.settings.cutout[field.key]"
                type="number"
                min="0"
                max="100"
                step="1"
                :disabled="disabled"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onNumberInput(field, $event)"
                @blur="onNumberBlur(field, $event)"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="props.settings.cutout[field.key]"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="disabled"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="
              emit('update', {
                [field.key]: Number(($event.target as HTMLInputElement).value),
              })
            "
          />
        </div>
      </div>
    </div>
  </section>
</template>
