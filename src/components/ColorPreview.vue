<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Image as ImageIcon } from 'lucide-vue-next'
import PreviewLightbox from '@/components/PreviewLightbox.vue'
import { drawColorAdjusted } from '@/utils/image'
import { useI18n } from '@/composables/useI18n'
import type { ColorAdjustments } from '@/types'

const props = defineProps<{
  color: ColorAdjustments
  /** 预览底图（调色队列中第一张图片的源图） */
  imageUrl: string | null
}>()

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const bgImage = shallowRef<HTMLImageElement | null>(null)
const hasImage = ref(false)
const lightboxSrc = ref<string | null>(null)

/** 预览画布上限分辨率，兼顾清晰度与重绘性能 */
const MAX_WIDTH = 640
const MAX_HEIGHT = 420

let raf = 0
let token = 0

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
  drawColorAdjusted(ctx, img, width, height, props.color)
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
  drawColorAdjusted(ctx, img, width, height, props.color)
  lightboxSrc.value = canvas.toDataURL('image/png')
}

watch(
  () => props.imageUrl,
  (url) => {
    const current = ++token
    bgImage.value = null
    hasImage.value = false
    if (!url) return
    const img = new Image()
    img.onload = () => {
      if (current !== token) return
      bgImage.value = img
      hasImage.value = true
      scheduleDraw()
    }
    img.src = url
  },
  { immediate: true },
)

watch(() => props.color, scheduleDraw, { deep: true })

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
})
</script>

<template>
  <section
    class="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('color.previewTitle') }}
    </h2>
    <div
      class="flex min-h-[152px] flex-1 items-center justify-center rounded-md bg-gray-100 p-3 dark:bg-gray-800/60"
    >
      <canvas
        v-show="hasImage"
        ref="canvasRef"
        role="img"
        tabindex="0"
        :aria-label="t('color.previewTitle')"
        :title="t('preview.open')"
        class="max-h-full max-w-full cursor-zoom-in rounded-md shadow-md"
        @click="openLightbox"
        @keydown.enter.prevent="openLightbox"
        @keydown.space.prevent="openLightbox"
      ></canvas>
      <div
        v-if="!hasImage"
        class="flex flex-col items-center gap-2 py-8 text-center text-gray-500 dark:text-gray-400"
      >
        <ImageIcon :size="26" />
        <p class="text-sm">{{ t('color.previewEmpty') }}</p>
      </div>
    </div>

    <PreviewLightbox
      :src="lightboxSrc"
      :label="t('color.previewTitle')"
      @close="lightboxSrc = null"
    />
  </section>
</template>
