<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { useSelectOpen } from '@/composables/useSelectOpen'
import type { ProcessSettings, OutputFormat, RotateDeg, ResizeMode } from '@/types'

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

const isQualityEnabled = computed(() => props.settings.format !== 'image/png')

const formatSelect = useSelectOpen()
const resizeSelect = useSelectOpen()
const formatOpen = formatSelect.isOpen
const resizeOpen = resizeSelect.isOpen
</script>

<template>
  <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">处理参数</h2>

    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <!-- 输出格式 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          输出格式
        </label>
        <div class="relative">
          <select
            :value="settings.format"
            :disabled="disabled"
            class="select-no-arrow w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            v-on="formatSelect.handlers"
            @change="update('format', ($event.target as HTMLSelectElement).value as OutputFormat)"
          >
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
            <option value="image/webp">WebP</option>
          </select>
          <ChevronDown
            :size="16"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 transition-transform duration-200"
            :class="{ 'rotate-180': formatOpen }"
          />
        </div>
      </div>

      <!-- 压缩质量 -->
      <div>
        <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
          <span>压缩质量</span>
          <span class="text-xs text-gray-500 dark:text-gray-400">{{ qualityPercent }}%</span>
        </label>
        <input
          v-model.number="qualityPercent"
          type="range"
          min="1"
          max="100"
          :disabled="disabled || !isQualityEnabled"
          class="w-full accent-blue-600 disabled:opacity-50"
        />
        <p v-if="!isQualityEnabled" class="mt-1 text-xs text-gray-400">PNG 为无损格式</p>
      </div>

      <!-- 旋转 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          旋转
        </label>
        <div class="flex gap-1">
          <button
            v-for="deg in ([0, 90, 180, 270] as RotateDeg[])"
            :key="deg"
            type="button"
            :disabled="disabled"
            class="flex-1 rounded-md border px-2 py-1.5 text-xs font-medium transition disabled:opacity-50"
            :class="
              settings.rotate === deg
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300'
            "
            @click="update('rotate', deg)"
          >
            {{ deg }}°
          </button>
        </div>
      </div>

      <!-- 缩放模式 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          尺寸
        </label>
        <div class="relative">
          <select
            :value="settings.resizeMode"
            :disabled="disabled"
            class="select-no-arrow w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            v-on="resizeSelect.handlers"
            @change="update('resizeMode', ($event.target as HTMLSelectElement).value as ResizeMode)"
          >
            <option value="original">保持原尺寸</option>
            <option value="percent">按比例缩放</option>
            <option value="maxSide">最长边限制</option>
            <option value="width">指定宽度</option>
            <option value="height">指定高度</option>
          </select>
          <ChevronDown
            :size="16"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 transition-transform duration-200"
            :class="{ 'rotate-180': resizeOpen }"
          />
        </div>
      </div>

      <!-- 尺寸参数（按模式显示） -->
      <div v-if="settings.resizeMode === 'percent'">
        <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
          <span>缩放比例</span>
          <span class="text-xs text-gray-500 dark:text-gray-400">{{ settings.percent }}%</span>
        </label>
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

      <div v-else-if="settings.resizeMode === 'maxSide'">
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          最长边（px）
        </label>
        <input
          :value="settings.maxSide"
          type="number"
          min="1"
          :disabled="disabled"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @input="update('maxSide', Number(($event.target as HTMLInputElement).value))"
        />
      </div>

      <div v-else-if="settings.resizeMode === 'width'">
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          目标宽度（px）
        </label>
        <input
          :value="settings.width"
          type="number"
          min="1"
          :disabled="disabled"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @input="update('width', Number(($event.target as HTMLInputElement).value))"
        />
      </div>

      <div v-else-if="settings.resizeMode === 'height'">
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          目标高度（px）
        </label>
        <input
          :value="settings.height"
          type="number"
          min="1"
          :disabled="disabled"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @input="update('height', Number(($event.target as HTMLInputElement).value))"
        />
      </div>

      <!-- 比例锁定 -->
      <div
        v-if="settings.resizeMode === 'width' || settings.resizeMode === 'height'"
        class="flex items-end"
      >
        <label class="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input
            :checked="settings.lockAspect"
            type="checkbox"
            :disabled="disabled"
            class="h-4 w-4 rounded border-gray-300 accent-blue-600 disabled:opacity-50"
            @change="update('lockAspect', ($event.target as HTMLInputElement).checked)"
          />
          锁定宽高比
        </label>
      </div>

      <!-- 清除 EXIF -->
      <div class="flex items-end">
        <label class="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input
            :checked="settings.stripExif"
            type="checkbox"
            :disabled="disabled"
            class="h-4 w-4 rounded border-gray-300 accent-blue-600 disabled:opacity-50"
            @change="update('stripExif', ($event.target as HTMLInputElement).checked)"
          />
          清除 EXIF 隐私信息
        </label>
      </div>
    </div>
  </section>
</template>
