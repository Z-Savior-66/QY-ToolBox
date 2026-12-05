<script setup lang="ts">
import { useI18n } from '@/composables/useI18n'
import { SIZE_PRESETS } from '@/utils/presets'
import type { PresetFrame, ProcessSettings } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<PresetFrame>): void
}>()

const { t } = useI18n()

const FITS: PresetFrame['fit'][] = ['contain', 'cover']

function selectPreset(preset: { id: string; width: number; height: number }) {
  emit('update', { id: preset.id, width: preset.width, height: preset.height })
}

function setFit(fit: PresetFrame['fit']) {
  emit('update', { fit })
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('preset.title') }}
    </h2>

    <!-- 预设选择 -->
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <button
        v-for="preset in SIZE_PRESETS"
        :key="preset.id"
        type="button"
        :disabled="disabled"
        class="rounded-md border px-2 py-2 text-left transition disabled:opacity-50"
        :class="
          props.settings.preset.id === preset.id
            ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50'
            : 'border-gray-300 bg-white hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700'
        "
        @click="selectPreset(preset)"
      >
        <span
          class="block text-sm font-medium"
          :class="
            props.settings.preset.id === preset.id
              ? 'text-blue-700 dark:text-blue-300'
              : 'text-gray-700 dark:text-gray-300'
          "
        >
          {{ t(`preset.${preset.id}`) }}
        </span>
        <span class="block text-[11px] text-gray-500 dark:text-gray-400">
          {{ preset.width }} × {{ preset.height }}
        </span>
      </button>
    </div>

    <!-- 适配方式 -->
    <div class="mt-5">
      <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('preset.fit') }}
      </label>
      <div class="flex h-[38px] items-center gap-1">
        <button
          v-for="fit in FITS"
          :key="fit"
          type="button"
          :disabled="disabled"
          class="flex-1 rounded-md border px-2 py-2 text-sm font-medium transition disabled:opacity-50"
          :class="
            props.settings.preset.fit === fit
              ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
              : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
          "
          :title="fit === 'cover' ? t('preset.coverTitle') : t('preset.containTitle')"
          @click="setFit(fit)"
        >
          {{ fit === 'cover' ? t('preset.cover') : t('preset.contain') }}
        </button>
      </div>
    </div>
  </section>
</template>
