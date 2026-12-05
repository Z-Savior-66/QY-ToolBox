<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import NumberInput from '@/components/NumberInput.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useSelectOpen } from '@/composables/useSelectOpen'
import { useI18n } from '@/composables/useI18n'
import { createDefaultSettings } from '@/composables/useTaskQueue'
import type { ProcessSettings, OutputFormat, ResizeMode } from '@/types'

/** 默认参数（输入框清空后恢复用） */
const defaults = createDefaultSettings()

const { t } = useI18n()

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<ProcessSettings>): void
}>()

function update<K extends keyof ProcessSettings>(key: K, value: ProcessSettings[K]) {
  emit('update', { [key]: value } as Partial<ProcessSettings>)
}

const qualityPercent = computed({
  get: () => Math.round(props.settings.quality * 100),
  set: (v: number) => update('quality', v / 100),
})

/** 手动输入旋转角度（-180~180，强制整数；空值留给失焦处理） */
function onRotateInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const value = Number(el.value)
  if (!Number.isFinite(value)) return
  const rounded = Math.max(-180, Math.min(180, Math.round(value)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  update('rotate', rounded)
}

/** 旋转输入框清空后切走：恢复默认值 */
function onRotateBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const value = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(value)) {
    el.value = String(defaults.rotate)
    update('rotate', defaults.rotate)
  }
}

/** 手动输入压缩质量（1~100，强制整数；空值留给失焦处理） */
function onQualityInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const value = Number(el.value)
  if (!Number.isFinite(value)) return
  const rounded = Math.max(1, Math.min(100, Math.round(value)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  update('quality', rounded / 100)
}

/** 质量输入框清空后切走：恢复默认值 */
function onQualityBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const value = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(value)) {
    el.value = String(Math.round(defaults.quality * 100))
    update('quality', defaults.quality)
  }
}

/** 手动输入缩放比例（1~100，强制整数；空值留给失焦处理） */
function onPercentInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const value = Number(el.value)
  if (!Number.isFinite(value)) return
  const rounded = Math.max(1, Math.min(100, Math.round(value)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  update('percent', rounded)
}

/** 比例输入框清空后切走：恢复默认值 */
function onPercentBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const value = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(value)) {
    el.value = String(defaults.percent)
    update('percent', defaults.percent)
  }
}

/** 无损 / 无质量参数格式下质量滑块无效 */
const isQualityEnabled = computed(
  () => !['image/png', 'image/bmp', 'image/gif', 'image/tiff'].includes(props.settings.format),
)

const losslessHint = computed(() => {
  switch (props.settings.format) {
    case 'image/png':
      return 'settings.losslessPng'
    case 'image/bmp':
      return 'settings.losslessBmp'
    case 'image/tiff':
      return 'settings.losslessTiff'
    case 'image/gif':
      return 'settings.losslessGif'
    default:
      return ''
  }
})

const formatSelect = useSelectOpen()
const resizeSelect = useSelectOpen()
const formatOpen = formatSelect.isOpen
const resizeOpen = resizeSelect.isOpen

/** ICO 可选尺寸 */
const ICO_SIZE_OPTIONS = [16, 32, 48, 64, 128, 256]

/** 切换「全尺寸」（至少保留一项输出） */
function toggleIcoFull() {
  const next = !props.settings.icoFull
  if (!next && props.settings.icoSizes.length === 0) return
  update('icoFull', next)
}

/** 切换 ICO 尺寸（与全尺寸独立，至少保留一项输出） */
function toggleIcoSize(size: number) {
  const list = props.settings.icoSizes
  if (list.includes(size)) {
    if (list.length === 1 && !props.settings.icoFull) return
    update(
      'icoSizes',
      list.filter((s) => s !== size),
    )
  } else {
    update(
      'icoSizes',
      [...list, size].sort((a, b) => a - b),
    )
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 lg:min-h-[286px] dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mb-4 flex flex-wrap items-baseline gap-2">
      <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('settings.title') }}
      </h2>
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('settings.note') }}</p>
    </div>

    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <!-- 输出格式 -->
      <div>
        <label
          for="format-select"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('settings.format') }}
        </label>
        <div class="relative">
          <select
            id="format-select"
            :value="settings.format"
            :disabled="disabled"
            class="select-no-arrow w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            v-on="formatSelect.handlers"
            @change="update('format', ($event.target as HTMLSelectElement).value as OutputFormat)"
          >
            <option value="original">{{ t('settings.keepFormat') }}</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
            <option value="image/webp">WebP</option>
            <option value="image/avif">AVIF</option>
            <option value="image/gif">GIF</option>
            <option value="image/bmp">BMP</option>
            <option value="image/tiff">TIFF</option>
            <option value="image/x-icon">ICO</option>
          </select>
          <ChevronDown
            :size="16"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 transition-transform duration-200"
            :class="{ 'rotate-180': formatOpen }"
          />
        </div>
      </div>

      <!-- 压缩质量 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('settings.quality') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="qualityPercent"
                type="number"
                min="1"
                max="100"
                step="1"
                :disabled="disabled || !isQualityEnabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onQualityInput"
                @blur="onQualityBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="group relative flex h-[38px] items-center">
          <input
            v-model.number="qualityPercent"
            type="range"
            min="1"
            max="100"
            :disabled="disabled || !isQualityEnabled"
            class="w-full accent-blue-600 disabled:opacity-50"
          />
          <!-- 悬停提示：无损格式下滑块不可用 -->
          <span
            v-if="losslessHint"
            class="pointer-events-none absolute -top-6 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 dark:bg-gray-100 dark:text-gray-900"
          >
            {{ t(losslessHint) }}
          </span>
        </div>
      </div>

      <!-- 旋转（-180° ~ 180° 滑块，度数可手动编辑） -->
      <div>
        <div class="mb-1.5 flex items-center justify-between">
          <label class="text-sm font-medium text-gray-700 dark:text-gray-300">{{
            t('settings.rotate')
          }}</label>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="settings.rotate"
                type="number"
                min="-180"
                max="180"
                step="1"
                :disabled="disabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onRotateInput"
                @blur="onRotateBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">°</span>
          </span>
        </div>
        <div class="flex h-[38px] items-center">
          <input
            :value="settings.rotate"
            type="range"
            min="-180"
            max="180"
            step="1"
            :disabled="disabled"
            class="w-full accent-blue-600 disabled:opacity-50"
            @input="update('rotate', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>

      <!-- 缩放模式 -->
      <div>
        <label
          for="resize-select"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('settings.size') }}
        </label>
        <div class="relative">
          <select
            id="resize-select"
            :value="settings.resizeMode"
            :disabled="disabled"
            class="select-no-arrow w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            v-on="resizeSelect.handlers"
            @change="update('resizeMode', ($event.target as HTMLSelectElement).value as ResizeMode)"
          >
            <option value="original">{{ t('settings.original') }}</option>
            <option value="percent">{{ t('settings.percent') }}</option>
            <option value="maxSide">{{ t('settings.maxSide') }}</option>
            <option value="dimensions">{{ t('settings.dimensions') }}</option>
            <option value="width">{{ t('settings.width') }}</option>
            <option value="height">{{ t('settings.height') }}</option>
          </select>
          <ChevronDown
            :size="16"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 transition-transform duration-200"
            :class="{ 'rotate-180': resizeOpen }"
          />
        </div>
      </div>

      <!-- ICO 图标尺寸（多选，仅 ICO 格式显示，跨两列） -->
      <div v-if="settings.format === 'image/x-icon'" class="sm:col-span-2">
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('settings.icoSizes') }}
        </label>
        <div class="flex h-[38px] items-center gap-1.5">
          <button
            type="button"
            :disabled="disabled"
            class="shrink-0 rounded-md border px-2.5 py-2.5 text-xs font-medium transition disabled:opacity-50"
            :class="
              settings.icoFull
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
            "
            :title="t('settings.icoFullTitle')"
            @click="toggleIcoFull"
          >
            {{ t('settings.icoFull') }}
          </button>
          <button
            v-for="size in ICO_SIZE_OPTIONS"
            :key="size"
            type="button"
            :disabled="disabled"
            class="flex-1 rounded-md border px-1.5 py-2.5 text-xs font-medium transition disabled:opacity-50"
            :class="
              settings.icoSizes.includes(size)
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
            "
            :title="`${size}×${size}`"
            @click="toggleIcoSize(size)"
          >
            {{ size }}
          </button>
        </div>
      </div>

      <!-- 尺寸参数（按模式显示） -->
      <div v-if="settings.resizeMode === 'percent'">
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('settings.scale') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="settings.percent"
                type="number"
                min="1"
                max="100"
                step="1"
                :disabled="disabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onPercentInput"
                @blur="onPercentBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="settings.percent"
            type="range"
            min="1"
            max="100"
            :disabled="disabled"
            class="w-full accent-blue-600 disabled:opacity-50"
            @input="update('percent', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>

      <div v-else-if="settings.resizeMode === 'maxSide'">
        <label
          for="max-side"
          class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('settings.maxSideLabel') }}
        </label>
        <NumberInput
          id="max-side"
          :value="settings.maxSide"
          :min="1"
          :default-value="defaults.maxSide"
          :disabled="disabled"
          @update:value="update('maxSide', $event)"
        />
      </div>

      <div v-else-if="settings.resizeMode === 'width'">
        <div class="mb-1.5 flex items-center justify-between gap-1">
          <label
            for="target-width"
            class="whitespace-nowrap text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {{ t('settings.targetWidth') }}
          </label>
          <div
            class="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300"
          >
            <ToggleSwitch
              :model-value="settings.lockAspect"
              :disabled="disabled"
              @update:model-value="update('lockAspect', $event)"
            />
            <span
              class="cursor-pointer select-none"
              @click="!disabled && update('lockAspect', !settings.lockAspect)"
            >
              {{ t('settings.lockAspect') }}
            </span>
          </div>
        </div>
        <NumberInput
          id="target-width"
          :value="settings.width"
          :min="1"
          :default-value="defaults.width"
          :disabled="disabled"
          @update:value="update('width', $event)"
        />
      </div>

      <div v-else-if="settings.resizeMode === 'height'">
        <div class="mb-1.5 flex items-center justify-between gap-1">
          <label
            for="target-height"
            class="whitespace-nowrap text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {{ t('settings.targetHeight') }}
          </label>
          <div
            class="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300"
          >
            <ToggleSwitch
              :model-value="settings.lockAspect"
              :disabled="disabled"
              @update:model-value="update('lockAspect', $event)"
            />
            <span
              class="cursor-pointer select-none"
              @click="!disabled && update('lockAspect', !settings.lockAspect)"
            >
              {{ t('settings.lockAspect') }}
            </span>
          </div>
        </div>
        <NumberInput
          id="target-height"
          :value="settings.height"
          :min="1"
          :default-value="defaults.height"
          :disabled="disabled"
          @update:value="update('height', $event)"
        />
      </div>

      <div v-else-if="settings.resizeMode === 'dimensions'">
        <div class="flex items-end gap-2">
          <div class="min-w-0 flex-1">
            <label
              for="dim-width"
              class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {{ t('settings.targetWidth') }}
            </label>
            <NumberInput
              id="dim-width"
              :value="settings.width"
              :min="1"
              :default-value="defaults.width"
              :disabled="disabled"
              @update:value="update('width', $event)"
            />
          </div>
          <div class="min-w-0 flex-1">
            <label
              for="dim-height"
              class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {{ t('settings.targetHeight') }}
            </label>
            <NumberInput
              id="dim-height"
              :value="settings.height"
              :min="1"
              :default-value="defaults.height"
              :disabled="disabled"
              @update:value="update('height', $event)"
            />
          </div>
        </div>
      </div>

      <!-- 保持原尺寸：预留参数行高度，避免切换模式时面板高度跳动 -->
      <div v-else class="h-16" aria-hidden="true"></div>

      <!-- 比例锁定（指定宽高模式：与输入框同一行、垂直对齐） -->
      <div v-if="settings.resizeMode === 'dimensions'" class="flex items-end">
        <div class="flex h-[38px] items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <ToggleSwitch
            :model-value="settings.lockAspect"
            :disabled="disabled"
            @update:model-value="update('lockAspect', $event)"
          />
          <span
            class="cursor-pointer select-none"
            @click="!disabled && update('lockAspect', !settings.lockAspect)"
          >
            {{ t('settings.lockAspect') }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
