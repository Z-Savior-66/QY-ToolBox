<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'
import {
  Download,
  FlipHorizontal2,
  FlipVertical2,
  LoaderCircle,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  createBlobHandoffBuilder,
  useHandoffTarget,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import { formatBytes, getBaseName } from '@/utils/format'
import { canvasToBlob, getImageOutputFormat } from '@/utils/imageProcessing'

const { t } = useI18n()

const file = ref<File | null>(null)
const imageUrl = ref<string | null>(null)
const imageWidth = ref(0)
const imageHeight = ref(0)
const imgRef = ref<HTMLImageElement | null>(null)
const aspect = ref('free')
const flippedX = ref(false)
const flippedY = ref(false)
const processing = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)
const resultWidth = ref(0)
const resultHeight = ref(0)

let cropper: Cropper | null = null

const aspectOptions = computed(() => [
  { value: 'free', label: t('imageCrop.free') },
  { value: '1:1', label: '1:1' },
  { value: '4:3', label: '4:3' },
  { value: '3:4', label: '3:4' },
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
])

const metaText = computed(() => {
  if (!file.value) return ''
  return `${file.value.name} · ${imageWidth.value}×${imageHeight.value} · ${formatBytes(file.value.size)}`
})

function isImage(input: File): boolean {
  return /^image\//.test(input.type) || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(input.name)
}

function destroyCropper() {
  cropper?.destroy()
  cropper = null
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
  resultWidth.value = 0
  resultHeight.value = 0
}

function clearFile() {
  destroyCropper()
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
  file.value = null
  imageWidth.value = 0
  imageHeight.value = 0
  aspect.value = 'free'
  flippedX.value = false
  flippedY.value = false
  errorText.value = ''
  clearResult()
}

async function addFiles(files: FileList | File[]) {
  const input = Array.from(files)[0]
  if (!input) return
  if (!isImage(input)) {
    errorText.value = t('imageCrop.unsupported')
    return
  }
  errorText.value = ''
  clearFile()
  file.value = input
  imageUrl.value = URL.createObjectURL(input)
}

defineExpose({ addFiles })

useHandoffTarget('image/imageCrop', (payload) => addFiles(payload.files))

function onImageLoad(event: Event) {
  const image = event.target as HTMLImageElement
  imageWidth.value = image.naturalWidth
  imageHeight.value = image.naturalHeight
  destroyCropper()
  cropper = new Cropper(image, {
    viewMode: 1,
    autoCropArea: 0.85,
    background: false,
    responsive: true,
    guides: false,
    minContainerWidth: 240,
    minContainerHeight: 360,
    aspectRatio: NaN,
  })
}

function onDropFiles(files: FileList) {
  if (!processing.value) void addFiles(files)
}

function setAspect(value: string) {
  aspect.value = value
  if (!cropper) return
  if (value === 'free') {
    cropper.setAspectRatio(NaN)
    return
  }
  const [width, height] = value.split(':').map(Number)
  cropper.setAspectRatio(width / height)
}

function rotate(degree: number) {
  cropper?.rotate(degree)
}

function flip(direction: 'x' | 'y') {
  if (!cropper) return
  if (direction === 'x') {
    flippedX.value = !flippedX.value
    cropper.scaleX(flippedX.value ? -1 : 1)
  } else {
    flippedY.value = !flippedY.value
    cropper.scaleY(flippedY.value ? -1 : 1)
  }
}

function reset() {
  if (!cropper) return
  cropper.reset()
  flippedX.value = false
  flippedY.value = false
  aspect.value = 'free'
  cropper.setAspectRatio(NaN)
}

async function process() {
  if (!cropper || processing.value) return
  processing.value = true
  errorText.value = ''
  clearResult()
  try {
    const target = getImageOutputFormat(file.value)
    const canvas = cropper.getCroppedCanvas(
      target.mime === 'image/jpeg' ? { fillColor: '#ffffff' } : undefined,
    )
    resultWidth.value = canvas.width
    resultHeight.value = canvas.height
    const blob = await canvasToBlob(
      canvas,
      target.mime,
      target.mime === 'image/png' ? undefined : 0.92,
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(file.value?.name ?? '图片')}-裁剪.${target.ext}`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('imageCrop.failed')
  } finally {
    processing.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

const handoffMeta: HandoffMeta = { kind: 'image', count: 1 }

const buildHandoff = createBlobHandoffBuilder('image', () => resultBlob.value, {
  name: () => resultName.value,
})

onBeforeUnmount(() => {
  destroyCropper()
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <DropZone
      v-if="!file"
      accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif"
      drag-key="imageCrop.upload"
      hint-key="imageCrop.uploadHint"
      @files="onDropFiles"
    />

    <section
      v-else
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ metaText }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="processing"
          @click="clearFile"
        >
          {{ t('imageCrop.change') }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="option in aspectOptions"
            :key="option.value"
            type="button"
            :disabled="processing"
            :aria-pressed="aspect === option.value"
            class="rounded-md border px-2.5 py-1 text-xs font-medium transition disabled:opacity-50"
            :class="
              aspect === option.value
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                : 'border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800'
            "
            @click="setAspect(option.value)"
          >
            {{ option.label }}
          </button>
        </div>

        <div class="ml-auto flex items-center gap-1">
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
            :disabled="processing"
            :aria-label="t('imageCrop.rotateLeft')"
            :title="t('imageCrop.rotateLeft')"
            @click="rotate(-90)"
          >
            <RotateCcw :size="16" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
            :disabled="processing"
            :aria-label="t('imageCrop.rotateRight')"
            :title="t('imageCrop.rotateRight')"
            @click="rotate(90)"
          >
            <RotateCw :size="16" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1.5 transition hover:bg-gray-200 disabled:opacity-40 dark:hover:bg-gray-700"
            :class="flippedX ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'"
            :disabled="processing"
            :aria-label="t('imageCrop.flipH')"
            :title="t('imageCrop.flipH')"
            :aria-pressed="flippedX"
            @click="flip('x')"
          >
            <FlipHorizontal2 :size="16" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1.5 transition hover:bg-gray-200 disabled:opacity-40 dark:hover:bg-gray-700"
            :class="flippedY ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'"
            :disabled="processing"
            :aria-label="t('imageCrop.flipV')"
            :title="t('imageCrop.flipV')"
            :aria-pressed="flippedY"
            @click="flip('y')"
          >
            <FlipVertical2 :size="16" />
          </button>
          <button
            type="button"
            class="tap-target-sm relative rounded-md p-1.5 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
            :disabled="processing"
            :aria-label="t('imageCrop.reset')"
            :title="t('imageCrop.reset')"
            @click="reset"
          >
            <Undo2 :size="16" />
          </button>
        </div>
      </div>

      <div class="mt-4 min-h-[360px] overflow-hidden rounded-md bg-gray-950">
        <img
          ref="imgRef"
          :src="imageUrl ?? ''"
          alt=""
          class="block max-w-full"
          draggable="false"
          @load="onImageLoad"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-4 flex justify-end">
        <button
          type="button"
          :disabled="processing"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="processing" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{ processing ? t('imageCrop.processing') : t('imageCrop.export') }}
        </button>
      </div>
    </section>

    <section
      v-if="resultUrl && !processing"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('imageCrop.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <div class="mt-3 flex min-h-[160px] items-center justify-center overflow-hidden rounded-md bg-gray-950">
        <img :src="resultUrl" alt="" class="max-h-[420px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ resultWidth }}×{{ resultHeight }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <HandoffMenu source="image/imageCrop" :meta="handoffMeta" :build="buildHandoff" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('imageCrop.download') }}
          </button>
        </div>
      </div>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>
