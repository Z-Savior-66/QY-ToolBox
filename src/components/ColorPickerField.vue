<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Pipette } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{
  modelValue: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const { t } = useI18n()

const rootRef = ref<HTMLElement | null>(null)
const svRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)

/** HSV 分量（h 为 0~360，s/v 为 0~100，均为整数） */
const hue = ref(0)
const sat = ref(0)
const val = ref(100)

interface Rgb {
  r: number
  g: number
  b: number
}

function parseHex(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const n = Number.parseInt(match[1], 16)
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff }
}

function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

function rgbToHsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

function hsvToRgb(h: number, s: number, v: number): Rgb {
  const sn = s / 100
  const vn = v / 100
  const c = vn * sn
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = vn - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  }
}

const colorHex = computed(() => rgbToHex(hsvToRgb(hue.value, sat.value, val.value)))

/** 外部颜色变化时同步 HSV；保留当前色相，避免灰色/黑色时色相丢失 */
watch(
  () => props.modelValue,
  (value) => {
    const rgb = parseHex(value)
    if (!rgb) return
    if (rgbToHex(hsvToRgb(hue.value, sat.value, val.value)) === rgbToHex(rgb)) return
    const hsv = rgbToHsv(rgb)
    if (hsv.s > 0) hue.value = Math.round(hsv.h)
    sat.value = Math.round(hsv.s * 100)
    val.value = Math.round(hsv.v * 100)
  },
  { immediate: true },
)

function emitColor() {
  emit('update:modelValue', colorHex.value)
}

function pickSv(e: PointerEvent) {
  const el = svRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
  const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
  sat.value = Math.round(x * 100)
  val.value = Math.round((1 - y) * 100)
  emitColor()
}

/** 按压拖动选择饱和度/明度（指针移出面板仍持续跟踪） */
function onSvDown(e: PointerEvent) {
  if (props.disabled) return
  e.preventDefault()
  pickSv(e)
  const move = (ev: PointerEvent) => pickSv(ev)
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function onHueInput(e: Event) {
  hue.value = Number((e.target as HTMLInputElement).value)
  emitColor()
}

/** 应用一个十六进制颜色（输入框/取色器共用） */
function applyHexValue(value: string): boolean {
  const rgb = parseHex(value)
  if (!rgb) return false
  const hsv = rgbToHsv(rgb)
  if (hsv.s > 0) hue.value = Math.round(hsv.h)
  sat.value = Math.round(hsv.s * 100)
  val.value = Math.round(hsv.v * 100)
  emitColor()
  return true
}

function applyHex(input: HTMLInputElement) {
  const rgb = parseHex(input.value)
  if (!rgb) {
    input.value = colorHex.value
    return
  }
  applyHexValue(input.value)
  input.value = rgbToHex(rgb)
}

/** 屏幕取色器（仅 Chromium 系浏览器支持） */
interface EyeDropperApi {
  open(): Promise<{ sRGBHex: string }>
}

const supportsEyeDropper =
  typeof window !== 'undefined' &&
  typeof (window as unknown as { EyeDropper?: unknown }).EyeDropper === 'function'

async function pickFromScreen() {
  const Ctor = (window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper
  if (!Ctor) return
  try {
    const { sRGBHex } = await new Ctor().open()
    applyHexValue(sRGBHex)
  } catch {
    // 用户取消取色，忽略
  }
}

function onHexChange(e: Event) {
  applyHex(e.target as HTMLInputElement)
}

function onHexEnter(e: KeyboardEvent) {
  const input = e.target as HTMLInputElement
  applyHex(input)
  input.blur()
}

function toggle() {
  if (props.disabled) return
  isOpen.value = !isOpen.value
}

function onDocPointerDown(e: PointerEvent) {
  if (!isOpen.value) return
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) isOpen.value = false
}

function onDocKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) isOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown)
  document.addEventListener('keydown', onDocKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown)
  document.removeEventListener('keydown', onDocKeydown)
})
</script>

<template>
  <div ref="rootRef" class="relative">
    <button
      type="button"
      :disabled="disabled"
      class="no-press-scale h-[38px] w-full cursor-pointer rounded-md border border-gray-300 bg-white p-1 shadow-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800"
      :aria-label="t('watermark.color')"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      @click="toggle"
    >
      <span
        class="block h-full w-full rounded-sm border border-black/10 dark:border-white/10"
        :style="{ backgroundColor: modelValue }"
      ></span>
    </button>
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="isOpen"
        class="absolute top-full left-1/2 z-50 mt-2 w-full min-w-60 -translate-x-1/2 rounded-lg border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-700 dark:bg-gray-900"
        role="dialog"
        :aria-label="t('watermark.color')"
      >
        <div
          ref="svRef"
          class="relative h-24 w-full cursor-crosshair touch-none overflow-hidden rounded-md"
          :style="{
            background: `linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, hsl(${hue}, 100%, 50%))`,
          }"
          @pointerdown="onSvDown"
        >
          <span
            class="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm"
            :style="{ left: `${sat}%`, top: `${100 - val}%`, backgroundColor: colorHex }"
          ></span>
        </div>
        <input
          type="range"
          min="0"
          max="360"
          step="1"
          class="hue-slider mt-2 w-full"
          :value="hue"
          :aria-label="t('watermark.hue')"
          @input="onHueInput"
        />
        <div class="mt-2 flex items-center gap-1.5">
          <span
            class="h-6 w-6 shrink-0 rounded-md border border-gray-200 dark:border-gray-700"
            :style="{ backgroundColor: colorHex }"
          ></span>
          <input
            type="text"
            maxlength="7"
            spellcheck="false"
            :value="colorHex"
            class="h-7 min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-1.5 text-xs text-gray-900 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="($event.target as HTMLInputElement).select()"
            @change="onHexChange"
            @keydown.enter.prevent="onHexEnter"
          />
          <button
            v-if="supportsEyeDropper"
            type="button"
            class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-300 text-gray-600 transition hover:bg-gray-200 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
            :aria-label="t('watermark.eyedropper')"
            :title="t('watermark.eyedropper')"
            @click="pickFromScreen"
          >
            <Pipette :size="14" />
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
