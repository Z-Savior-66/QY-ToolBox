<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { Download, LoaderCircle, Trash2 } from 'lucide-vue-next'
import type { ImageTask } from '@/types'
import { blobToExt, blobToLabel, compressionRatio, formatBytes } from '@/utils/format'
import { useI18n } from '@/composables/useI18n'
import HandoffMenu from '@/components/HandoffMenu.vue'
import {
  createBlobHandoffBuilder,
  type HandoffMeta,
} from '@/composables/useToolHandoff'

const { t } = useI18n()

const props = defineProps<{
  task: ImageTask
  disabled?: boolean
  handoffSource?: string | null
}>()

const infoRef = ref<HTMLElement | null>(null)
const nameRef = ref<HTMLElement | null>(null)
/** 进度条容器的左偏移：文件名过长时右移避让 */
const barLeft = ref(0)

/** 网格切片展示切片名，普通任务展示原文件名 */
const displayName = computed(() =>
  props.task.grid ? `${props.task.baseName}.${props.task.ext}` : props.task.file.name,
)

/** 网格切片的源大小按切片数分摊，避免每张切片重复计入整图体积 */
const sourceBytes = computed(() => {
  const grid = props.task.grid
  return grid ? props.task.file.size / (grid.rows * grid.cols) : props.task.file.size
})

/** 缩略图地址：切片任务在预览就绪前不回退到整张原图 */
const thumbSrc = computed(() => {
  const task = props.task
  if (task.resultUrl) return task.resultUrl
  if (task.grid) return task.gridPreviewUrl
  return task.sourceUrl
})

/** 切片缩略图完整显示，避免与打开后的切片内容不一致 */
const thumbFit = computed(() => (props.task.grid ? 'object-contain' : 'object-cover'))

/** 网格切片展示切片对应的源图尺寸 */
const sourceDims = computed(() => {
  const task = props.task
  if (!task.sourceWidth) return ''
  const grid = task.grid
  if (!grid) return `${task.sourceWidth}×${task.sourceHeight}`
  const sx = Math.round((grid.col * task.sourceWidth) / grid.cols)
  const ex = Math.round(((grid.col + 1) * task.sourceWidth) / grid.cols)
  const sy = Math.round((grid.row * task.sourceHeight) / grid.rows)
  const ey = Math.round(((grid.row + 1) * task.sourceHeight) / grid.rows)
  return `${Math.max(1, ex - sx)}×${Math.max(1, ey - sy)}`
})

/** 测量文件名实际宽度，超过信息区 40% 时将进度条区域右移 */
function measureBarLeft() {
  const info = infoRef.value
  const name = nameRef.value
  if (!info || !name) return
  const infoWidth = info.clientWidth
  if (infoWidth === 0) return
  const style = getComputedStyle(name)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let textWidth = 0
  if (ctx) {
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    textWidth = ctx.measureText(displayName.value).width
  }
  barLeft.value =
    textWidth > infoWidth * 0.4 ? Math.min(textWidth + 16, Math.max(0, infoWidth - 200)) : 0
}

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  measureBarLeft()
  if (infoRef.value) {
    resizeObserver = new ResizeObserver(measureBarLeft)
    resizeObserver.observe(infoRef.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())
watch(displayName, measureBarLeft)

const emit = defineEmits<{
  (e: 'remove', id: string): void
  (e: 'retry', id: string): void
  (e: 'download', task: ImageTask): void
  (e: 'preview', task: ImageTask): void
}>()

const statusText = computed(() => {
  if (props.task.converting) return t('task.converting')
  switch (props.task.status) {
    case 'pending':
      return t('task.pending')
    case 'processing':
      return t('task.processing')
    case 'done':
      return t('task.done')
    case 'error':
      return t('task.error')
    default:
      return ''
  }
})

const statusColor = computed(() => {
  if (props.task.converting) {
    return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
  }
  switch (props.task.status) {
    case 'pending':
      return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
    case 'processing':
      return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
    case 'done':
      return 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300'
    case 'error':
      return 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
    default:
      return ''
  }
})

const ratio = computed(() => {
  if (props.task.status !== 'done' || !props.task.resultBlob) return null
  return compressionRatio(sourceBytes.value, props.task.resultBlob.size)
})

const downloadName = computed(() => `${props.task.baseName}.${blobToExt(props.task.resultBlob)}`)

const resultFormatLabel = computed(() => blobToLabel(props.task.resultBlob))

const handoffMeta = computed<HandoffMeta>(() => ({ kind: 'image', count: 1 }))

const buildHandoff = createBlobHandoffBuilder('image', () => props.task.resultBlob, {
  name: () => downloadName.value,
  emptyMessage: '任务尚未生成结果',
})
</script>

<template>
  <div
    class="flex gap-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
  >
    <!-- 缩略图（点击或回车预览） -->
    <div
      role="button"
      tabindex="0"
      class="relative h-20 w-20 flex-shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-gray-800"
      :title="
        task.status === 'done'
          ? t('task.previewResult')
          : task.grid
            ? t('task.previewSlice')
            : t('task.previewOriginal')
      "
      :aria-label="t('task.previewLabel', { name: displayName })"
      @click="emit('preview', task)"
      @keydown.enter.prevent="emit('preview', task)"
      @keydown.space.prevent="emit('preview', task)"
    >
      <img
        v-if="thumbSrc"
        :src="thumbSrc"
        :alt="displayName"
        class="h-full w-full transition duration-300 hover:scale-105"
        :class="thumbFit"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center text-gray-500 dark:text-gray-400"
      >
        <LoaderCircle :size="18" class="animate-spin" />
      </div>
      <div
        v-if="task.status === 'processing' || task.converting"
        class="absolute inset-0 flex items-center justify-center bg-black/40"
      >
        <LoaderCircle :size="24" class="animate-spin text-white" />
      </div>
    </div>

    <!-- 信息 -->
    <div ref="infoRef" class="relative flex min-w-0 flex-1 flex-col">
      <!-- 状态徽记：右上角 -->
      <span
        class="absolute right-0 top-0 inline-flex w-16 items-center justify-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-300"
        :class="statusColor"
      >
        {{ statusText }}
      </span>

      <!-- 名称+大小 -->
      <div>
        <p
          ref="nameRef"
          class="truncate pr-20 text-sm font-medium text-gray-900 dark:text-gray-100"
          :title="displayName"
        >
          {{ displayName }}
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          <span v-if="task.sourceWidth"> {{ sourceDims }} · </span>
          {{ formatBytes(sourceBytes) }}
          <template v-if="task.status === 'done' && task.resultBlob">
            <span class="mx-1.5">→</span>
            <span class="text-gray-700 dark:text-gray-200">
              {{ task.resultWidth }}×{{ task.resultHeight }} ·
              {{ formatBytes(task.resultBlob.size) }}
            </span>
            <span
              v-if="ratio !== null"
              class="ml-1.5 font-medium"
              :class="
                ratio >= 0
                  ? 'text-green-700 dark:text-green-400'
                  : 'text-amber-700 dark:text-amber-400'
              "
            >
              {{ ratio >= 0 ? '-' : '+' }}{{ Math.abs(ratio).toFixed(1) }}%
            </span>
          </template>
        </p>
        <p v-if="task.status === 'error'" class="mt-1 text-xs text-red-700 dark:text-red-400">
          {{ task.error?.startsWith('task.error') ? t(task.error) : task.error }}
        </p>
      </div>

      <!-- 处理进度：垂直居中悬浮；文件名过长时整体右移避让 -->
      <div
        v-if="task.status === 'processing'"
        class="pointer-events-none absolute inset-y-0 right-0 flex items-center justify-center"
        :style="{ left: `${barLeft}px` }"
      >
        <div class="flex w-[188px] max-w-full items-center">
          <div class="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div
              class="h-full rounded-full bg-indigo-500 transition-all duration-200"
              :style="{ width: `${task.progress}%` }"
            ></div>
          </div>
          <span class="ml-2 shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {{ t(task.stage) }} {{ task.progress }}%
          </span>
        </div>
      </div>

      <!-- 操作 -->
      <div class="mt-auto flex flex-wrap items-center gap-2">
        <button
          v-if="task.status === 'done'"
          type="button"
          class="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          :disabled="disabled"
          @click="emit('download', task)"
        >
          <Download :size="14" :stroke-width="2" />
          {{ t('task.download', { format: resultFormatLabel }) }}
        </button>
        <button
          v-if="task.status === 'error' || task.status === 'done'"
          type="button"
          class="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          :disabled="disabled"
          @click="emit('retry', task.id)"
        >
          {{ task.status === 'error' ? t('task.retry') : t('task.reprocess') }}
        </button>
        <HandoffMenu
          v-if="task.status === 'done' && task.resultBlob && handoffSource"
          :source="handoffSource"
          :meta="handoffMeta"
          :build="buildHandoff"
          compact
        />
        <div class="ml-auto flex min-w-0 items-center gap-2">
          <span
            v-if="task.status === 'done'"
            class="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400"
          >
            {{ downloadName }}
          </span>
          <button
            type="button"
            class="tap-target-sm relative inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            :disabled="disabled || task.status === 'processing'"
            :aria-label="t('task.delete')"
            :title="t('task.delete')"
            @click="emit('remove', task.id)"
          >
            <Trash2 :size="15" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
