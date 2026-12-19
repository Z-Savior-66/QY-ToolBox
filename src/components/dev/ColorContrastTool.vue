<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeftRight, Check, X } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import { useI18n } from '@/composables/useI18n'
import { contrastReport, formatHexColor, parseHexColor } from '@/utils/dev/colorContrast'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

const foreground = ref('#1f2937')
const background = ref('#ffffff')

const foregroundRgb = computed(() => parseHexColor(foreground.value))
const backgroundRgb = computed(() => parseHexColor(background.value))

const report = computed(() => {
  if (!foregroundRgb.value || !backgroundRgb.value) return null
  return contrastReport(foregroundRgb.value, backgroundRgb.value)
})

const invalid = computed(
  () => (!foregroundRgb.value && foreground.value.trim().length > 0) ||
    (!backgroundRgb.value && background.value.trim().length > 0),
)

// 分别绑定两个选择器，写回各自的文本输入
const foregroundPicker = computed({
  get: () => (foregroundRgb.value ? formatHexColor(foregroundRgb.value) : '#000000'),
  set: (value: string) => {
    foreground.value = value
  },
})

const backgroundPicker = computed({
  get: () => (backgroundRgb.value ? formatHexColor(backgroundRgb.value) : '#ffffff'),
  set: (value: string) => {
    background.value = value
  },
})

const checks = computed(() => {
  if (!report.value) return []
  return [
    {
      key: 'normal',
      label: t('dev.contrast.normalText'),
      aa: report.value.aaNormal,
      aaa: report.value.aaaNormal,
    },
    {
      key: 'large',
      label: t('dev.contrast.largeText'),
      aa: report.value.aaLarge,
      aaa: report.value.aaaLarge,
    },
  ]
})

function swapColors() {
  const current = foreground.value
  foreground.value = background.value
  background.value = current
}
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('dev.contrast.foreground') }}
            </span>
            <div class="flex gap-2">
              <input
                v-model="foreground"
                type="text"
                spellcheck="false"
                class="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                :class="{ 'border-red-400 dark:border-red-700': !foregroundRgb && foreground }"
                @focus="selectAllOnFocus"
              />
              <div class="w-14 shrink-0">
                <ColorPickerField v-model="foregroundPicker" />
              </div>
            </div>
          </label>
        </div>

        <button
          type="button"
          class="mb-0.5 inline-flex h-9 w-9 items-center justify-center justify-self-center rounded-md border border-gray-300 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          :aria-label="t('dev.contrast.foreground')"
          @click="swapColors"
        >
          <ArrowLeftRight :size="15" />
        </button>

        <div>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('dev.contrast.background') }}
            </span>
            <div class="flex gap-2">
              <input
                v-model="background"
                type="text"
                spellcheck="false"
                class="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                :class="{ 'border-red-400 dark:border-red-700': !backgroundRgb && background }"
                @focus="selectAllOnFocus"
              />
              <div class="w-14 shrink-0">
                <ColorPickerField v-model="backgroundPicker" />
              </div>
            </div>
          </label>
        </div>
      </div>

      <p v-if="invalid" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ t('dev.contrast.invalid') }}
      </p>
    </section>

    <template v-if="report && foregroundRgb && backgroundRgb">
      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
          <div>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('dev.contrast.ratio') }}
            </p>
            <p class="mt-1 font-mono text-4xl font-semibold text-gray-900 dark:text-gray-100">
              {{ report.ratio.toFixed(2) }}<span class="text-2xl">:1</span>
            </p>
          </div>

          <dl class="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-6 gap-y-2 text-sm">
            <dt></dt>
            <dd class="text-center text-xs font-medium text-gray-500 dark:text-gray-400">
              {{ t('dev.contrast.aa') }}
            </dd>
            <dd class="text-center text-xs font-medium text-gray-500 dark:text-gray-400">
              {{ t('dev.contrast.aaa') }}
            </dd>

            <template v-for="row in checks" :key="row.key">
              <dt class="text-gray-600 dark:text-gray-300">{{ row.label }}</dt>
              <dd
                v-for="(pass, grade) in [row.aa, row.aaa]"
                :key="grade"
                class="flex items-center justify-center gap-1 text-xs font-medium"
                :class="pass ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'"
              >
                <Check v-if="pass" :size="14" />
                <X v-else :size="14" />
                {{ pass ? t('dev.contrast.pass') : t('dev.contrast.fail') }}
              </dd>
            </template>
          </dl>
        </div>

        <p class="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          {{ t('dev.contrast.hint') }}
        </p>
      </section>

      <section
        class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800"
        :style="{ backgroundColor: formatHexColor(backgroundRgb) }"
      >
        <div class="px-5 py-2.5 text-xs font-medium opacity-70" :style="{ color: formatHexColor(foregroundRgb) }">
          {{ t('dev.contrast.sample') }}
        </div>
        <div class="px-5 pt-1 pb-4" :style="{ color: formatHexColor(foregroundRgb) }">
          <p class="text-base">{{ t('dev.contrast.sampleText') }}</p>
          <p class="mt-2 text-2xl font-semibold">{{ t('dev.contrast.sampleLarge') }}</p>
        </div>
      </section>
    </template>
  </div>
</template>
