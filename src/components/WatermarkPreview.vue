<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Image as ImageIcon } from 'lucide-vue-next'
import PreviewLightbox from '@/components/PreviewLightbox.vue'
import { drawWatermark } from '@/utils/image'
import { useI18n } from '@/composables/useI18n'
import type { WatermarkSettings } from '@/types'

const props = defineProps<{
  watermark: WatermarkSettings
  /** 预览底图（队列中第一张图片的源图） */
  imageUrl: string | null
  /** 图片水印源图 */
  watermarkImageUrl: string | null
}>()

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
/** 解码后的底图与水印图（DOM 对象不做深响应，避免代理影响 Canvas 绘制） */
const bgImage = shallowRef<HTMLImageElement | null>(null)
const markImage = shallowRef<HTMLImageElement | null>(null)
const hasImage = ref(false)
const lightboxSrc = ref<string | null>(null)

/** 预览画布上限分辨率，兼顾清晰度与重绘性能 */
const MAX_WIDTH = 640
const MAX_HEIGHT = 420

let raf = 0
let bgToken = 0
let markToken = 0

/** 预览随机种子：拖动参数时布局保持稳定，仅在开启不规则或更换图片时重新随机 */
let seed = Math.floor(Math.random() * 0xffffffff)

function mulberry32(value: number): () => number {
  let a = value >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function draw() {
  const canvas = canvasRef.value
  const img = bgImage.value
  if (!canvas || !img) return
  const scale = Math.min(MAX_WIDTH / img.naturalWidth, MAX_HEIGHT / img.naturalHeight, 1)
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  if (props.watermark.enabled) {
    drawWatermark(canvas, {
      type: props.watermark.type,
      text: props.watermark.text,
      sizePercent: props.watermark.sizePercent,
      color: props.watermark.color,
      opacity: props.watermark.opacity,
      positions: props.watermark.positions,
      irregular: props.watermark.irregular,
      random: mulberry32(seed),
      rotation: props.watermark.rotation,
      image: markImage.value,
    })
  }
}

function scheduleDraw() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => {
    raf = 0
    draw()
  })
}

/** 打开大图预览：按高分辨率重新渲染，避免放大后模糊 */
function openLightbox() {
  const img = bgImage.value
  if (!img) return
  const scale = Math.min(2560 / img.naturalWidth, 2560 / img.naturalHeight, 1)
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(img, 0, 0, width, height)
  if (props.watermark.enabled) {
    drawWatermark(canvas, {
      type: props.watermark.type,
      text: props.watermark.text,
      sizePercent: props.watermark.sizePercent,
      color: props.watermark.color,
      opacity: props.watermark.opacity,
      positions: props.watermark.positions,
      irregular: props.watermark.irregular,
      random: mulberry32(seed),
      rotation: props.watermark.rotation,
      image: markImage.value,
    })
  }
  lightboxSrc.value = canvas.toDataURL('image/png')
}

watch(
  () => props.imageUrl,
  (url) => {
    const token = ++bgToken
    bgImage.value = null
    hasImage.value = false
    if (!url) return
    seed = Math.floor(Math.random() * 0xffffffff)
    const img = new Image()
    img.onload = () => {
      if (token !== bgToken) return
      bgImage.value = img
      hasImage.value = true
      scheduleDraw()
    }
    img.src = url
  },
  { immediate: true },
)

watch(
  () => props.watermarkImageUrl,
  (url) => {
    const token = ++markToken
    markImage.value = null
    scheduleDraw()
    if (!url) return
    const img = new Image()
    img.onload = () => {
      if (token !== markToken) return
      markImage.value = img
      scheduleDraw()
    }
    img.src = url
  },
  { immediate: true },
)

watch(() => props.watermark, scheduleDraw, { deep: true })

watch(
  () => props.watermark.irregular,
  (on) => {
    if (on) seed = Math.floor(Math.random() * 0xffffffff)
    scheduleDraw()
  },
)

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
})
</script>

<template>
  <section
    class="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('watermark.previewTitle') }}
    </h2>
    <div
      class="flex min-h-[200px] flex-1 items-center justify-center rounded-md bg-gray-100 p-3 dark:bg-gray-800/60"
    >
      <canvas
        v-show="hasImage"
        ref="canvasRef"
        role="img"
        tabindex="0"
        :aria-label="t('watermark.previewTitle')"
        :title="t('preview.open')"
        class="max-h-[320px] max-w-full cursor-zoom-in rounded-md shadow-md"
        @click="openLightbox"
        @keydown.enter.prevent="openLightbox"
        @keydown.space.prevent="openLightbox"
      ></canvas>
      <div
        v-if="!hasImage"
        class="flex flex-col items-center gap-2 py-8 text-center text-gray-500 dark:text-gray-400"
      >
        <ImageIcon :size="26" />
        <p class="text-sm">{{ t('watermark.previewEmpty') }}</p>
      </div>
    </div>

    <PreviewLightbox
      :src="lightboxSrc"
      :label="t('watermark.previewTitle')"
      @close="lightboxSrc = null"
    />
  </section>
</template>
