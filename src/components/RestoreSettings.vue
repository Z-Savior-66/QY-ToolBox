<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RotateCcw, ScanFace, Sparkles } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { analyzeRestoreSettings, DEFAULT_RESTORE_SETTINGS } from '@/utils/image'
import { aiFaceState, ensureAiFaceReady } from '@/utils/aiFaceRestore'
import type { ProcessSettings, RestoreSettings } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
  /** 队列中是否已有图片（自动修复需要图片） */
  hasImage?: boolean
  /** 用于自动分析的首张图片 */
  imageUrl?: string | null
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<RestoreSettings>): void
}>()

const { t } = useI18n()

interface FieldDef {
  key: Exclude<keyof RestoreSettings, 'ai'>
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

/** 分析失败时的兜底预设（AI 开关不属于数值预设） */
const AUTO_PRESET: Omit<RestoreSettings, 'ai'> = {
  denoise: 35,
  sharpen: 35,
  whiteBalance: 60,
  brightness: 105,
  contrast: 110,
  saturation: 110,
}

const isAnalyzing = ref(false)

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

/** 按首张图片的分析结果生成参数，分析失败时退回固定预设 */
async function applyAuto() {
  if (isAnalyzing.value) return
  isAnalyzing.value = true
  try {
    const analyzed = props.imageUrl ? await analyzeRestoreSettings(props.imageUrl) : {}
    emit('update', { ...AUTO_PRESET, ...analyzed })
  } catch {
    emit('update', { ...AUTO_PRESET })
  } finally {
    isAnalyzing.value = false
  }
}

function reset() {
  emit('update', { ...DEFAULT_RESTORE_SETTINGS, ai: props.settings.restore.ai })
}

const aiEnabled = computed(() => props.settings.restore.ai)

/** 开启时立即开始下载/加载模型，失败可在面板内重试 */
function toggleAi() {
  const next = !props.settings.restore.ai
  emit('update', { ai: next })
  if (next) void ensureAiFaceReady().catch(() => {})
}

function retryAi() {
  void ensureAiFaceReady().catch(() => {})
}

onMounted(() => {
  if (props.settings.restore.ai) void ensureAiFaceReady().catch(() => {})
})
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
          :disabled="disabled || !hasImage || isAnalyzing"
          :title="!hasImage ? t('restore.needImage') : undefined"
          class="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          @click="applyAuto"
        >
          <Sparkles :size="13" />
          {{ isAnalyzing ? t('restore.analyzing') : t('restore.auto') }}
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

    <div
      class="mt-5 rounded-lg border border-blue-100 bg-blue-50/50 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/20"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-start gap-2.5">
          <ScanFace :size="18" class="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-gray-800 dark:text-gray-200">
                {{ t('restore.ai') }}
              </span>
              <span
                class="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 dark:bg-blue-900/60 dark:text-blue-300"
              >
                GFPGAN
              </span>
            </div>
            <p class="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
              {{ t('restore.aiHint') }}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="aiEnabled"
          :aria-label="t('restore.ai')"
          :disabled="disabled"
          class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50"
          :class="aiEnabled ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'"
          @click="toggleAi"
        >
          <span
            class="inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform"
            :class="aiEnabled ? 'translate-x-[18px]' : 'translate-x-[2px]'"
          ></span>
        </button>
      </div>

      <div
        v-if="aiEnabled"
        class="mt-2.5 border-t border-blue-100 pt-2.5 dark:border-blue-900/50"
      >
        <div class="flex items-center justify-between gap-2">
          <p
            class="text-xs"
            :class="
              aiFaceState.status === 'error'
                ? 'text-red-600 dark:text-red-400'
                : aiFaceState.status === 'ready'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-blue-600 dark:text-blue-400'
            "
            :title="aiFaceState.status === 'error' ? aiFaceState.error : undefined"
          >
            <template v-if="aiFaceState.status === 'downloading'">
              {{ t('restore.aiDownloading', { percent: Math.round(aiFaceState.fraction * 100) }) }}
            </template>
            <template
              v-else-if="aiFaceState.status === 'loading' || aiFaceState.status === 'idle'"
            >
              {{ t('restore.aiLoading') }}
            </template>
            <template v-else-if="aiFaceState.status === 'ready'">
              {{ t('restore.aiReady') }} ·
              {{ aiFaceState.provider === 'webgpu' ? t('restore.aiGpu') : t('restore.aiCpu') }}
            </template>
            <template v-else>{{ t('restore.aiError') }}</template>
          </p>
          <button
            v-if="aiFaceState.status === 'error'"
            type="button"
            :disabled="disabled"
            class="shrink-0 text-xs font-medium text-blue-600 underline underline-offset-2 disabled:opacity-50 dark:text-blue-400"
            @click="retryAi"
          >
            {{ t('restore.aiRetry') }}
          </button>
        </div>

        <div
          v-if="aiFaceState.status === 'downloading'"
          class="mt-1.5 h-1 overflow-hidden rounded-full bg-blue-100 dark:bg-blue-900/60"
        >
          <div
            class="h-full rounded-full bg-blue-600 transition-[width] duration-200 dark:bg-blue-400"
            :style="{ width: `${Math.round(aiFaceState.fraction * 100)}%` }"
          ></div>
        </div>

        <p
          v-if="aiFaceState.status === 'ready' && aiFaceState.provider === 'wasm'"
          class="mt-1.5 text-xs text-amber-600 dark:text-amber-400"
        >
          {{ t('restore.aiSlow') }}
        </p>
        <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ t('restore.aiPreviewHint') }}
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('restore.aiClassicHint') }}
        </p>
      </div>
    </div>
  </section>
</template>
