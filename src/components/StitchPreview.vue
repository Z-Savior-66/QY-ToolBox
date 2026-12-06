<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Image as ImageIcon } from 'lucide-vue-next'
import PreviewLightbox from '@/components/PreviewLightbox.vue'
import { useI18n } from '@/composables/useI18n'
import type { StitchSettings } from '@/types'

const props = defineProps<{
  images: HTMLImageElement[]
  settings: StitchSettings
}>()

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const hasImages = computed(() => props.images.length > 0)
const lightboxSrc = ref<string | null>(null)

/** 预览画布上限分辨率，兼顾清晰度与重绘性能 */
const MAX_WIDTH = 560
const MAX_HEIGHT = 400

let raf = 0

function computeLayout() {
  const images = props.images
  if (!images.length) return null
  const vertical = props.settings.direction === 'vertical'
  const target = vertical
    ? Math.max(...images.map((img) => img.naturalWidth))
    : Math.max(...images.map((img) => img.naturalHeight))
  const sizes = images.map((img) => {
    if (vertical) {
      return {
        w: target,
        h: Math.max(1, Math.round((img.naturalHeight * target) / img.naturalWidth)),
      }
    }
    return {
      w: Math.max(1, Math.round((img.naturalWidth * target) / img.naturalHeight)),
      h: target,
    }
  })
  const gap = Math.max(0, Math.round(props.settings.gap))
  const main =
    sizes.reduce((sum, s) => sum + (vertical ? s.h : s.w), 0) +
    gap * Math.max(0, images.length - 1)
  return { vertical, sizes, width: vertical ? target : main, height: vertical ? main : target, gap }
}

function draw() {
  const canvas = canvasRef.value
  const layout = computeLayout()
  if (!canvas || !layout) return
  const scale = Math.min(MAX_WIDTH / layout.width, MAX_HEIGHT / layout.height, 1)
  const width = Math.max(1, Math.round(layout.width * scale))
  const height = Math.max(1, Math.round(layout.height * scale))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = props.settings.background
  ctx.fillRect(0, 0, width, height)

  let offset = 0
  for (let i = 0; i < props.images.length; i++) {
    const img = props.images[i]
    const { w, h } = layout.sizes[i]
    if (layout.vertical) {
      ctx.drawImage(img, 0, offset, w * scale, h * scale)
      offset += (h + layout.gap) * scale
    } else {
      ctx.drawImage(img, offset, 0, w * scale, h * scale)
      offset += (w + layout.gap) * scale
    }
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
  const layout = computeLayout()
  if (!layout) return
  const scale = Math.min(2560 / layout.width, 2560 / layout.height, 1)
  const width = Math.max(1, Math.round(layout.width * scale))
  const height = Math.max(1, Math.round(layout.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = props.settings.background
  ctx.fillRect(0, 0, width, height)

  let offset = 0
  for (let i = 0; i < props.images.length; i++) {
    const img = props.images[i]
    const { w, h } = layout.sizes[i]
    if (layout.vertical) {
      ctx.drawImage(img, 0, offset, w * scale, h * scale)
      offset += (h + layout.gap) * scale
    } else {
      ctx.drawImage(img, offset, 0, w * scale, h * scale)
      offset += (w + layout.gap) * scale
    }
  }
  lightboxSrc.value = canvas.toDataURL('image/png')
}

watch([() => props.images, () => props.settings], scheduleDraw, { deep: true })

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
})
</script>

<template>
  <section
    class="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
  >
    <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
      {{ t('stitch.previewTitle') }}
    </h2>
    <div
      class="flex min-h-[152px] flex-1 items-center justify-center rounded-md bg-gray-100 p-3 dark:bg-gray-800/60"
    >
      <canvas
        v-show="hasImages"
        ref="canvasRef"
        role="img"
        tabindex="0"
        :aria-label="t('stitch.previewTitle')"
        :title="t('preview.open')"
        class="max-h-full max-w-full cursor-zoom-in rounded-md shadow-md"
        @click="openLightbox"
        @keydown.enter.prevent="openLightbox"
        @keydown.space.prevent="openLightbox"
      ></canvas>
      <div
        v-if="!hasImages"
        class="flex flex-col items-center gap-2 py-8 text-center text-gray-500 dark:text-gray-400"
      >
        <ImageIcon :size="26" />
        <p class="text-sm">{{ t('stitch.previewEmpty') }}</p>
      </div>
    </div>

    <PreviewLightbox
      :src="lightboxSrc"
      :label="t('stitch.previewTitle')"
      @close="lightboxSrc = null"
    />
  </section>
</template>
