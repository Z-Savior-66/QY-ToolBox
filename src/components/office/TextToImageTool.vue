<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, Copy, Download, Image, X } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { canvasToBlob, downloadBlob, selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

const text = ref('')
const fontKey = ref('sans')
const fontSize = ref(36)
const color = ref('#111827')
const background = ref('#ffffff')
const transparent = ref(false)
const width = ref(800)
const padding = ref(40)
const lineHeight = ref(1.6)
const align = ref<'left' | 'center' | 'right'>('left')

const canvasRef = ref<HTMLCanvasElement | null>(null)
const errorText = ref('')
const copied = ref(false)
const hasPreview = ref(false)
const previewSrc = ref('')
let renderTimer: ReturnType<typeof setTimeout> | null = null
let copyTimer: ReturnType<typeof setTimeout> | null = null

function openPreview() {
  if (!canvasRef.value || !hasPreview.value) return
  previewSrc.value = canvasRef.value.toDataURL('image/png')
}

function closePreview() {
  previewSrc.value = ''
}

const fontOptions = computed(() => [
  { value: 'system', label: t('office.textImage.fontSystem') },
  { value: 'sans', label: t('office.textImage.fontSans') },
  { value: 'serif', label: t('office.textImage.fontSerif') },
  { value: 'kai', label: t('office.textImage.fontKai') },
  { value: 'mono', label: t('office.textImage.fontMono') },
])
const alignOptions = computed(() => [
  { value: 'left', label: t('office.textImage.alignLeft') },
  { value: 'center', label: t('office.textImage.alignCenter') },
  { value: 'right', label: t('office.textImage.alignRight') },
])

const FONT_STACKS: Record<string, string> = {
  system:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  sans: '"Heiti SC", "Microsoft YaHei", "PingFang SC", Arial, sans-serif',
  serif: '"Songti SC", "SimSun", "Noto Serif SC", Georgia, serif',
  kai: '"Kaiti SC", "KaiTi", "STKaiti", serif',
  mono: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  source: string,
  maxWidth: number,
): string[] {
  const lines: string[] = []
  for (const paragraph of source.split('\n')) {
    if (!paragraph) {
      lines.push('')
      continue
    }
    const tokens = paragraph.match(/[㐀-䶿一-鿿]|[^\s㐀-䶿一-鿿]+|\s+/g) ?? []
    let line = ''
    const pushLine = () => {
      lines.push(line.trimEnd())
      line = ''
    }
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        if (line) line += ' '
        continue
      }
      const candidate = line + token
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate
        continue
      }
      if (line) {
        pushLine()
      }
      if (ctx.measureText(token).width <= maxWidth) {
        line = token
        continue
      }
      // 超长连续字符（如网址）按字符拆分
      for (const char of Array.from(token)) {
        if (line && ctx.measureText(line + char).width > maxWidth) pushLine()
        line += char
      }
    }
    if (line || !lines.length) lines.push(line.trimEnd())
  }
  return lines.length ? lines : ['']
}

function render() {
  errorText.value = ''
  if (!text.value.trim()) {
    hasPreview.value = false
    return
  }
  const canvas = canvasRef.value
  if (!canvas) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const logicalWidth = Math.max(160, Math.min(2400, width.value || 800))
  const fontSizeValue = Math.max(8, Math.min(200, fontSize.value || 36))
  const paddingValue = Math.max(0, Math.min(200, padding.value || 0))
  const lineHeightValue = Math.max(1, Math.min(3, lineHeight.value || 1.6))
  const fontStack = FONT_STACKS[fontKey.value] ?? FONT_STACKS.sans
  const font = `${fontSizeValue}px ${fontStack}`

  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  if (!measureCtx) {
    errorText.value = t('office.common.error')
    return
  }
  measureCtx.font = font
  const lines = wrapText(measureCtx, text.value, logicalWidth - paddingValue * 2)
  const lineHeightPx = fontSizeValue * lineHeightValue
  const logicalHeight = Math.max(
    fontSizeValue + paddingValue * 2,
    Math.ceil(paddingValue * 2 + lines.length * lineHeightPx),
  )

  canvas.width = Math.round(logicalWidth * dpr)
  canvas.height = Math.round(logicalHeight * dpr)
  canvas.style.width = `${Math.min(logicalWidth, 720)}px`
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  if (!transparent.value) {
    ctx.fillStyle = background.value
    ctx.fillRect(0, 0, logicalWidth, logicalHeight)
  }
  ctx.font = font
  ctx.fillStyle = color.value
  ctx.textBaseline = 'top'
  ctx.textAlign = align.value
  const x =
    align.value === 'center' ? logicalWidth / 2 : align.value === 'right' ? logicalWidth - paddingValue : paddingValue
  lines.forEach((line, index) => {
    ctx.fillText(line, x, paddingValue + index * lineHeightPx)
  })
  hasPreview.value = true
}

function scheduleRender() {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(render, 120)
}

watch(
  [text, fontKey, fontSize, color, background, transparent, width, padding, lineHeight, align],
  scheduleRender,
)

async function exportImage(type: 'image/png' | 'image/jpeg' | 'image/webp') {
  if (!canvasRef.value || !hasPreview.value) return
  let source = canvasRef.value
  if (type === 'image/jpeg' && transparent.value) {
    const flattened = document.createElement('canvas')
    flattened.width = source.width
    flattened.height = source.height
    const ctx = flattened.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, flattened.width, flattened.height)
    ctx.drawImage(source, 0, 0)
    source = flattened
  }
  const blob = await canvasToBlob(source, type, type === 'image/png' ? undefined : 0.92)
  const extension = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp'
  downloadBlob(blob, `text-image.${extension}`)
}

async function copyImage() {
  if (!canvasRef.value || !hasPreview.value) return
  try {
    const blob = await canvasToBlob(canvasRef.value, 'image/png')
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    errorText.value = t('office.common.copyFailed')
  }
}

onMounted(() => {
  render()
})

onBeforeUnmount(() => {
  if (renderTimer) clearTimeout(renderTimer)
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
    <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <label class="block">
        <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.textImage.content') }}
        </span>
        <textarea
          v-model="text"
          rows="7"
          :placeholder="t('office.textImage.placeholder')"
          class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </label>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.font') }}
          </span>
          <SelectField v-model="fontKey" :options="fontOptions" />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.size') }}
          </span>
          <input
            v-model.number="fontSize"
            type="number"
            min="8"
            max="200"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <div>
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.color') }}
          </span>
          <ColorPickerField v-model="color" />
        </div>
        <div>
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.background') }}
          </span>
          <ColorPickerField v-model="background" :disabled="transparent" />
        </div>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.width') }}
          </span>
          <input
            v-model.number="width"
            type="number"
            min="160"
            max="2400"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.padding') }}
          </span>
          <input
            v-model.number="padding"
            type="number"
            min="0"
            max="200"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.lineHeight') }}
          </span>
          <input
            v-model.number="lineHeight"
            type="number"
            min="1"
            max="3"
            step="0.1"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('office.textImage.align') }}
          </span>
          <SelectField v-model="align" :options="alignOptions" />
        </label>
      </div>

      <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <ToggleSwitch v-model="transparent" />
        {{ t('office.textImage.transparent') }}
      </label>
      <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('office.textImage.hint') }}</p>
    </section>

    <section class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        <Image :size="16" />
        {{ t('office.common.preview') }}
      </div>
      <div class="mt-4 flex flex-1 items-center justify-center">
        <button
          type="button"
          class="checkerboard flex aspect-square w-full max-w-[300px] cursor-zoom-in items-center justify-center overflow-hidden rounded-md border border-gray-200 p-4 transition hover:border-gray-300 dark:border-gray-800 dark:hover:border-gray-700"
          :disabled="!hasPreview"
          :aria-label="t('office.common.preview')"
          @click="openPreview"
        >
          <canvas v-show="hasPreview" ref="canvasRef" class="max-h-full max-w-full rounded-md shadow-sm"></canvas>
          <p v-if="!hasPreview" class="max-w-[220px] text-center text-sm text-gray-500 dark:text-gray-400">
            {{ t('office.textImage.empty') }}
          </p>
        </button>
      </div>
      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="exportImage('image/png')"
        >
          <Download :size="15" />
          PNG
        </button>
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="exportImage('image/jpeg')"
        >
          <Download :size="15" />
          JPG
        </button>
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="exportImage('image/webp')"
        >
          <Download :size="15" />
          WebP
        </button>
        <button
          type="button"
          :disabled="!hasPreview"
          class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="copyImage"
        >
          <Check v-if="copied" :size="15" class="text-green-700 dark:text-green-400" />
          <Copy v-else :size="15" />
          {{ copied ? t('office.textImage.copied') : t('office.textImage.copyImage') }}
        </button>
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="previewSrc"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
        role="dialog"
        aria-modal="true"
        @click.self="closePreview"
      >
        <button
          type="button"
          class="tap-target absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-700 transition hover:bg-white dark:bg-gray-800/90 dark:text-gray-200 dark:hover:bg-gray-700"
          :aria-label="t('office.common.close')"
          @click="closePreview"
        >
          <X :size="18" />
        </button>
        <img
          :src="previewSrc"
          :alt="t('office.common.preview')"
          class="max-h-full max-w-full rounded-md object-contain shadow-2xl"
        />
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.checkerboard {
  background-color: #ffffff;
  background-image:
    linear-gradient(45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(-45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e5e7eb 75%),
    linear-gradient(-45deg, transparent 75%, #e5e7eb 75%);
  background-size: 16px 16px;
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
}

:global(.dark) .checkerboard {
  background-color: #111827;
  background-image:
    linear-gradient(45deg, #374151 25%, transparent 25%),
    linear-gradient(-45deg, #374151 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #374151 75%),
    linear-gradient(-45deg, transparent 75%, #374151 75%);
}
</style>
