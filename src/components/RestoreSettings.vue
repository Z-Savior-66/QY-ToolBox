<script setup lang="ts">
import { RotateCcw, Sparkles } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { DEFAULT_RESTORE_SETTINGS } from '@/utils/image'
import type { ProcessSettings, RestoreSettings } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<RestoreSettings>): void
}>()

const { t } = useI18n()

interface FieldDef {
  key: keyof RestoreSettings
  labelKey: string
  min: number
  max: number
}

const FIELDS: FieldDef[] = [
  { key: 'denoise', labelKey: 'restore.denoise', min: 0, max: 100 },
  { key: 'sharpen', labelKey: 'restore.sharpen', min: 0, max: 100 },
  { key: 'whiteBalance', labelKey: 'restore.whiteBalance', min: 0, max: 100 },
  { key: 'brightness', labelKey: 'restore.brightness', min: 0, max: 200 },
  { key: 'contrast', labelKey: 'restore.contrast', min: 0, max: 200 },
  { key: 'saturation', labelKey: 'restore.saturation', min: 0, max: 200 },
]

/** 一键自动修复预设 */
const AUTO_PRESET: RestoreSettings = {
  denoise: 35,
  sharpen: 35,
  whiteBalance: 60,
  brightness: 105,
  contrast: 110,
  saturation: 110,
}

function update(field: FieldDef, value: number) {
  emit('update', { [field.key]: value } as Partial<RestoreSettings>)
}

/** 精确输入：限制范围并强制整数 */
function onNumberInput(field: FieldDef, e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(field.min, Math.min(field.max, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  update(field, rounded)
}

/** 清空失焦时恢复默认值 */
function onNumberBlur(field: FieldDef, e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    const def = DEFAULT_RESTORE_SETTINGS[field.key]
    el.value = String(def)
    update(field, def)
  }
}

function applyAuto() {
  emit('update', { ...AUTO_PRESET })
}

function reset() {
  emit('update', { ...DEFAULT_RESTORE_SETTINGS })
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('restore.title') }}
      </h2>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :disabled="disabled"
          class="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          @click="applyAuto"
        >
          <Sparkles :size="13" />
          {{ t('restore.auto') }}
        </button>
        <button
          type="button"
          :disabled="disabled"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="reset"
        >
          <RotateCcw :size="13" />
          {{ t('restore.reset') }}
        </button>
      </div>
    </div>

    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="field in FIELDS" :key="field.key">
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t(field.labelKey) }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="props.settings.restore[field.key]"
                type="number"
                :min="field.min"
                :max="field.max"
                step="1"
                :disabled="disabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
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
            :value="props.settings.restore[field.key]"
            type="range"
            :min="field.min"
            :max="field.max"
            step="1"
            :disabled="disabled"
            class="w-full accent-blue-600 disabled:opacity-50"
            @input="update(field, Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>
    </div>
  </section>
</template>
