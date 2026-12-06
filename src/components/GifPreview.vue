<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { Image as ImageIcon } from 'lucide-vue-next'
import PreviewLightbox from '@/components/PreviewLightbox.vue'
import { useI18n } from '@/composables/useI18n'
import type { GifSettings } from '@/types'

const props = defineProps<{
  images: HTMLImageElement[]
  settings: GifSettings
}>()

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const lightboxSrc = ref<string | null>(null)
/** 预览画布上限分辨率，兼顾清晰度与重绘性能 */
const MAX_WIDTH = 560
const MAX_HEIGHT = 400

let timer: number | null = null
let frameIndex = 0

function computeLayout() {
  const images = props.images
  if (!images.length) return null
  const naturalWidth = Math.max(...images.map((img) => img.naturalWidth))
  const targetWidth = Math.max(
    1,
    Math.round(props.settings.width > 0 ? props.settings.width : naturalWidth),
  )
  const sizes = images.map((img) => ({
    w: targetWidth,
    h: Math.max(1, Math.round((img.naturalHeight * targetWidth) / img.naturalWidth)),
  }))
  return { targetWidth, height: Math.max(...sizes.map((s) => s.h)), sizes }
}

function drawFrame(index: number) {
  const canvas = canvasRef.value
  const layout = computeLayout()
  if (!canvas || !layout) return
  const scale = Math.min(MAX_WIDTH / layout.targetWidth, MAX_HEIGHT / layout.height, 1)
  const width = Math.max(1, Math.round(layout.targetWidth * scale))
  const height = Math.max(1, Math.round(layout.height * scale))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = props.settings.background
  ctx.fillRect(0, 0, width, height)
  const img = props.images[index % props.images.length]
  const size = layout.sizes[index % layout.sizes.length]
  const drawWidth = size.w * scale
  const drawHeight = size.h * scale
  ctx.drawImage(
    img,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  )
}

/** 打开大图预览（当前帧，高分辨率重新渲染） */
function openLightbox() {
  const layout = computeLayout()
  if (!layout) return
  const scale = Math.min(2560 / layout.targetWidth, 2560 / layout.height, 1)
  const width = Math.max(1, Math.round(layout.targetWidth * scale))
  const height = Math.max(1, Math.round(layout.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = props.settings.background
  ctx.fillRect(0, 0, width, height)

  const index = frameIndex % props.images.length
  const img = props.images[index]
  const size = layout.sizes[index]
  const drawWidth = size.w * scale
  const drawHeight = size.h * scale
  ctx.drawImage(
    img,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  )
  lightboxSrc.value = canvas.toDataURL('image/png')
}

function stop() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function start() {
  stop()
  frameIndex = 0
  drawFrame(0)
  if (props.images.length > 1) {
    timer = window.setInterval(() => {
      frameIndex = (frameIndex + 1) % props.images.length
      drawFrame(frameIndex)
    }, Math.max(50, Math.round(props.settings.delay)))
  }
}

watch([() => props.images, () => props.settings], start, { deep: true })

onBeforeUnmount(stop)
</script>

<template>
  <section
    class="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('gif.previewTitle') }}
    </h2>
    <div
      class="flex min-h-[152px] flex-1 items-center justify-center rounded-md bg-gray-100 p-3 dark:bg-gray-800/60"
    >
      <canvas
        v-show="images.length > 0"
        ref="canvasRef"
        role="img"
        tabindex="0"
        :aria-label="t('gif.previewTitle')"
        :title="t('preview.open')"
        class="max-h-full max-w-full cursor-zoom-in rounded-md shadow-md"
        @click="openLightbox"
        @keydown.enter.prevent="openLightbox"
        @keydown.space.prevent="openLightbox"
      ></canvas>
      <div
        v-if="!images.length"
        class="flex flex-col items-center gap-2 py-8 text-center text-gray-500 dark:text-gray-400"
      >
        <ImageIcon :size="26" />
        <p class="text-sm">{{ t('gif.previewEmpty') }}</p>
      </div>
    </div>

    <PreviewLightbox
      :src="lightboxSrc"
      :label="t('gif.previewTitle')"
      @close="lightboxSrc = null"
    />
  </section>
</template>
