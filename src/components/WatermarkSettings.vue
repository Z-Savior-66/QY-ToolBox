<script setup lang="ts">
import { computed, ref } from 'vue'
import { ImageUp, X } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import type { ProcessSettings, WatermarkPosition, WatermarkType } from '@/types'

const props = defineProps<{
  settings: ProcessSettings
  watermarkImageUrl: string | null
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<ProcessSettings['watermark']>): void
  (e: 'uploadWatermark', file: File): void
  (e: 'clearWatermarkImage'): void
}>()

const { t } = useI18n()

const wm = computed(() => props.settings.watermark)
const controlsDisabled = computed(() => props.disabled)

const POSITIONS: WatermarkPosition[] = [
  'top-left',
  'top-center-left',
  'top-center-right',
  'top-right',
  'middle-left',
  'middle-center-left',
  'middle-center-right',
  'middle-right',
  'bottom-left',
  'bottom-center-left',
  'bottom-center-right',
  'bottom-right',
]

const fileRef = ref<HTMLInputElement | null>(null)

/** 切换水印位置（多选，至少保留一个） */
function togglePosition(pos: WatermarkPosition) {
  const list = wm.value.positions
  if (list.includes(pos)) {
    if (list.length === 1) return
    emit('update', { positions: list.filter((p) => p !== pos) })
  } else {
    emit('update', { positions: [...list, pos] })
  }
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('uploadWatermark', file)
  input.value = ''
}

const opacityPercent = computed({
  get: () => Math.round(wm.value.opacity * 100),
  set: (v: number) => emit('update', { opacity: v / 100 }),
})

/** 精确输入：大小（1~50，强制整数） */
function onSizeInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(1, Math.min(50, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  emit('update', { sizePercent: rounded })
}

function onSizeBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = '5'
    emit('update', { sizePercent: 5 })
  }
}

/** 精确输入：不透明度（0~100，强制整数） */
function onOpacityInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const rounded = Math.max(0, Math.min(100, Math.round(v)))
  if (el.value !== String(rounded)) el.value = String(rounded)
  emit('update', { opacity: rounded / 100 })
}

function onOpacityBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = '10'
    emit('update', { opacity: 0.1 })
  }
}

/** 精确输入：旋转（-180~180，按 5° 取整） */
function onRotationInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (el.value.trim() === '') return
  const v = Number(el.value)
  if (!Number.isFinite(v)) return
  const snapped = Math.max(-180, Math.min(180, Math.round(v / 5) * 5))
  if (el.value !== String(snapped)) el.value = String(snapped)
  emit('update', { rotation: snapped })
}

function onRotationBlur(e: FocusEvent) {
  const el = e.target as HTMLInputElement
  const v = Number(el.value)
  if (el.value.trim() === '' || !Number.isFinite(v)) {
    el.value = '-45'
    emit('update', { rotation: -45 })
  }
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 lg:min-h-[286px] dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('watermark.title') }}
    </h2>

    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <!-- 水印类型 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('watermark.typeText') }} / {{ t('watermark.typeImage') }}
        </label>
        <div class="flex h-[38px] items-center gap-1">
          <button
            v-for="type in ['text', 'image'] as WatermarkType[]"
            :key="type"
            type="button"
            :disabled="controlsDisabled"
            class="flex-1 rounded-md border px-2 py-2 text-sm font-medium transition disabled:opacity-50"
            :class="
              wm.type === type
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
            "
            @click="emit('update', { type })"
          >
            {{ type === 'text' ? t('watermark.typeText') : t('watermark.typeImage') }}
          </button>
        </div>
      </div>

      <!-- 文字水印内容 + 颜色 -->
      <template v-if="wm.type === 'text'">
        <div class="sm:col-span-2">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('watermark.textLabel') }}
          </label>
          <input
            :value="wm.text"
            type="text"
            maxlength="100"
            :disabled="controlsDisabled"
            :placeholder="t('watermark.textPlaceholder')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @input="emit('update', { text: ($event.target as HTMLInputElement).value })"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('watermark.color') }}
          </label>
          <ColorPickerField
            :model-value="wm.color"
            :disabled="controlsDisabled || wm.irregular"
            @update:model-value="emit('update', { color: $event })"
          />
        </div>
      </template>

      <!-- 图片水印 -->
      <template v-else>
        <div class="sm:col-span-2">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('watermark.imageLabel') }}
          </label>
          <div class="flex h-[38px] items-center gap-2">
            <div
              v-if="watermarkImageUrl"
              class="h-[38px] w-[38px] shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-100 dark:border-gray-700 dark:bg-gray-800"
            >
              <img :src="watermarkImageUrl" alt="" class="h-full w-full object-contain" />
            </div>
            <button
              type="button"
              :disabled="controlsDisabled"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="fileRef?.click()"
            >
              <ImageUp :size="16" />
              {{ t('watermark.chooseImage') }}
            </button>
            <button
              v-if="watermarkImageUrl"
              type="button"
              :disabled="controlsDisabled"
              class="inline-flex items-center gap-1 rounded-md px-2 py-2 text-sm text-gray-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              @click="emit('clearWatermarkImage')"
            >
              <X :size="14" />
              {{ t('watermark.removeImage') }}
            </button>
            <span v-if="!watermarkImageUrl" class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('watermark.noImage') }}
            </span>
          </div>
          <input ref="fileRef" type="file" accept="image/*" class="hidden" @change="onPick" />
        </div>
      </template>

      <!-- 大小 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('watermark.size') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="wm.sizePercent"
                type="number"
                min="1"
                max="50"
                step="1"
                :disabled="controlsDisabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onSizeInput"
                @blur="onSizeBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="wm.sizePercent"
            type="range"
            min="1"
            max="50"
            step="1"
            :disabled="controlsDisabled"
            class="w-full accent-blue-600 disabled:opacity-50"
            @input="
              emit('update', { sizePercent: Number(($event.target as HTMLInputElement).value) })
            "
          />
        </div>
      </div>

      <!-- 不透明度 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('watermark.opacity') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="opacityPercent"
                type="number"
                min="0"
                max="100"
                step="1"
                :disabled="controlsDisabled"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onOpacityInput"
                @blur="onOpacityBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            v-model.number="opacityPercent"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="controlsDisabled"
            class="w-full accent-blue-600 disabled:opacity-50"
          />
        </div>
      </div>

      <!-- 旋转 -->
      <div>
        <label
          class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          <span>{{ t('watermark.rotation') }}</span>
          <span class="flex items-center">
            <span class="group/numin inline-flex">
              <input
                :value="wm.rotation"
                type="number"
                min="-180"
                max="180"
                step="5"
                :disabled="controlsDisabled || wm.irregular"
                class="w-9 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                @focus="($event.target as HTMLInputElement).select()"
                @input="onRotationInput"
                @blur="onRotationBlur"
              />
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">°</span>
          </span>
        </label>
        <div class="flex h-[38px] items-center">
          <input
            :value="wm.rotation"
            type="range"
            min="-180"
            max="180"
            step="5"
            :disabled="controlsDisabled || wm.irregular"
            class="w-full accent-blue-600 disabled:opacity-50"
            @input="emit('update', { rotation: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>
      </div>

      <!-- 位置（4×3 网格） -->
      <div>
        <div class="mb-1.5 flex items-center justify-between gap-1">
          <label class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('watermark.position') }}
          </label>
          <label
            class="flex cursor-pointer items-center gap-1 text-sm font-medium whitespace-nowrap text-gray-700 dark:text-gray-300"
            :title="t('watermark.irregularTitle')"
          >
            <ToggleSwitch
              :model-value="wm.irregular"
              :disabled="controlsDisabled"
              :aria-label="t('watermark.irregularTitle')"
              @update:model-value="emit('update', { irregular: $event })"
            />
            {{ t('watermark.irregular') }}
          </label>
        </div>
        <div class="grid w-fit grid-cols-4 gap-1">
          <button
            v-for="pos in POSITIONS"
            :key="pos"
            type="button"
            :disabled="controlsDisabled || wm.irregular"
            class="h-7 w-7 rounded border transition disabled:opacity-50"
            :class="
              wm.positions.includes(pos)
                ? 'border-blue-500 bg-blue-500/80'
                : 'border-gray-300 bg-white hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700'
            "
            :title="t(`pos.${pos}`)"
            :aria-label="t(`pos.${pos}`)"
            :aria-pressed="wm.positions.includes(pos)"
            @click="togglePosition(pos)"
          ></button>
        </div>
      </div>
    </div>
  </section>
</template>
