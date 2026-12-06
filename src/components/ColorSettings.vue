<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown, RotateCcw, Sparkles } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { analyzeColorSettings, DEFAULT_COLOR_ADJUSTMENTS } from '@/utils/image'
import type { ColorAdjustments, ProcessSettings } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
  /** 用于自动调色分析的首张图片 */
  imageUrl?: string | null
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<ColorAdjustments>): void
}>()

const { t } = useI18n()

interface FieldDef {
  key: keyof ColorAdjustments
  labelKey: string
  min: number
  max: number
  unit: string
}

const FIELDS: FieldDef[] = [
  { key: 'brightness', labelKey: 'color.brightness', min: 0, max: 200, unit: '%' },
  { key: 'contrast', labelKey: 'color.contrast', min: 0, max: 200, unit: '%' },
  { key: 'saturation', labelKey: 'color.saturation', min: 0, max: 200, unit: '%' },
  { key: 'vibrance', labelKey: 'color.vibrance', min: -100, max: 100, unit: '' },
  { key: 'exposure', labelKey: 'color.exposure', min: -100, max: 100, unit: '' },
]

const ADVANCED_FIELDS: FieldDef[] = [
  { key: 'hue', labelKey: 'color.hue', min: -180, max: 180, unit: '°' },
  { key: 'noise', labelKey: 'color.noise', min: 0, max: 100, unit: '' },
  { key: 'balance', labelKey: 'color.balance', min: -100, max: 100, unit: '' },
  { key: 'sepia', labelKey: 'color.sepia', min: 0, max: 100, unit: '%' },
  { key: 'sharpen', labelKey: 'color.sharpen', min: 0, max: 100, unit: '' },
  { key: 'blur', labelKey: 'color.blur', min: 0, max: 100, unit: '' },
]

/** 进阶选项是否展开 */
const advancedOpen = ref(false)

function update(field: FieldDef, value: number) {
  emit('update', { [field.key]: value } as Partial<ColorAdjustments>)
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
    const def = DEFAULT_COLOR_ADJUSTMENTS[field.key]
    el.value = String(def)
    update(field, def)
  }
}

function reset() {
  emit('update', { ...DEFAULT_COLOR_ADJUSTMENTS })
}

const isAnalyzing = ref(false)

/** 按首张图片的亮度/对比度/饱和度生成基础调色参数 */
async function applyAuto() {
  if (isAnalyzing.value || !props.imageUrl) return
  isAnalyzing.value = true
  try {
    const analyzed = await analyzeColorSettings(props.imageUrl)
    emit('update', analyzed)
  } finally {
    isAnalyzing.value = false
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex items-center justify-between">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('color.title') }}
      </h2>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :disabled="disabled || !imageUrl || isAnalyzing"
          :title="!imageUrl ? t('color.needImage') : undefined"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="applyAuto"
        >
          <Sparkles :size="13" />
          {{ isAnalyzing ? t('color.analyzing') : t('color.auto') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :aria-expanded="advancedOpen"
          @click="advancedOpen = !advancedOpen"
        >
          {{ t('color.advanced') }}
          <ChevronDown
            :size="14"
            class="transition-transform duration-200"
            :class="{ 'rotate-180': advancedOpen }"
          />
        </button>
        <button
          type="button"
          :disabled="disabled"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="reset"
        >
          <RotateCcw :size="13" />
          {{ t('color.reset') }}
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
                :value="props.settings.color[field.key]"
                type="number"
                :min="field.min"
                :max="field.max"
                step="1"
                :disabled="disabled"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onNumberInput(field, $event)"
                @blur="onNumberBlur(field, $event)"
              />
            </span>
            <span v-if="field.unit" class="text-xs text-gray-500 dark:text-gray-400">
              {{ field.unit }}
            </span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="props.settings.color[field.key]"
            type="range"
            :min="field.min"
            :max="field.max"
            step="1"
            :disabled="disabled"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="update(field, Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>
    </div>

    <!-- 进阶选项 -->
    <div
      v-if="advancedOpen"
      class="mt-5 grid gap-5 border-t border-gray-200 pt-5 sm:grid-cols-2 lg:grid-cols-3 dark:border-gray-800"
    >
      <div v-for="field in ADVANCED_FIELDS" :key="field.key">
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t(field.labelKey) }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="props.settings.color[field.key]"
                type="number"
                :min="field.min"
                :max="field.max"
                step="1"
                :disabled="disabled"
                class="w-9 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onNumberInput(field, $event)"
                @blur="onNumberBlur(field, $event)"
              />
            </span>
            <span v-if="field.unit" class="text-xs text-gray-500 dark:text-gray-400">
              {{ field.unit }}
            </span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="props.settings.color[field.key]"
            type="range"
            :min="field.min"
            :max="field.max"
            step="1"
            :disabled="disabled"
            class="w-full accent-indigo-600 disabled:opacity-50"
            @input="update(field, Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>
    </div>
  </section>
</template>
