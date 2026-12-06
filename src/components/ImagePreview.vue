<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { X, ChevronsLeftRight, LoaderCircle, RotateCw, ZoomIn, ZoomOut } from 'lucide-vue-next'
import type { ImageTask } from '@/types'
import { useI18n } from '@/composables/useI18n'

const { t } = useI18n()

const props = defineProps<{
  /** 为 null 时关闭（保留组件以播放关闭动画） */
  task: ImageTask | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

/** 已完成且有结果时启用原图/结果对比（网格切片不对比整图） */
const isCompare = computed(
  () =>
    props.task?.status === 'done' &&
    !!props.task?.resultUrl &&
    !!props.task?.sourceUrl &&
    !props.task?.grid,
)

/** 网格切片展示切片名 */
const displayName = computed(() =>
  props.task?.grid ? `${props.task.baseName}.${props.task.ext}` : (props.task?.file.name ?? ''),
)

/** 普通模式预览地址：切片任务在预览就绪前不回退到整张原图 */
const previewSrc = computed(() => {
  const task = props.task
  if (!task) return null
  if (task.resultUrl) return task.resultUrl
  if (task.grid) return task.gridPreviewUrl
  return task.sourceUrl
})

/** 展示尺寸：处理后结果 > 九宫格切片 > 原图 */
const displaySize = computed(() => {
  const task = props.task
  if (!task) return null
  if (task.status === 'done' && task.resultWidth) {
    return { width: task.resultWidth, height: task.resultHeight }
  }
  if (task.grid && task.sourceWidth) {
    const { row, col, rows, cols } = task.grid
    const sx = Math.round((col * task.sourceWidth) / cols)
    const ex = Math.round(((col + 1) * task.sourceWidth) / cols)
    const sy = Math.round((row * task.sourceHeight) / rows)
    const ey = Math.round(((row + 1) * task.sourceHeight) / rows)
    return { width: Math.max(1, ex - sx), height: Math.max(1, ey - sy) }
  }
  if (task.sourceWidth) return { width: task.sourceWidth, height: task.sourceHeight }
  return null
})

/** 对比分界位置（百分比，左侧为原图，右侧为处理后） */
const split = ref(50)
const containerRef = ref<HTMLElement | null>(null)
let dragging = false

/** 缩放比例与旋转角度 */
const MIN_SCALE = 0.25
const MAX_SCALE = 4
const scale = ref(1)
const rotation = ref(0)
const zoomPercent = computed(() => Math.round(scale.value * 100))

function zoom(delta: number) {
  scale.value = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, Math.round((scale.value + delta) * 100) / 100),
  )
}

function rotate() {
  rotation.value = (rotation.value + 90) % 360
}

const mediaStyle = computed(() => ({
  zoom: scale.value,
  transform: `rotate(${rotation.value}deg)`,
}))

/** 旋转后分界线随图片方向变化，拖动方向也跟着切换 */
const compareCursor = computed(() =>
  rotation.value % 180 === 0 ? 'cursor-ew-resize' : 'cursor-ns-resize',
)

/** 对比容器的宽高比（以结果尺寸为准） */
const compareStyle = computed(() => {
  const w = props.task?.resultWidth || 1
  const h = props.task?.resultHeight || 1
  return {
    aspectRatio: `${w} / ${h}`,
    width: `min(90vw, calc(78vh * ${w / h}))`,
  }
})

function updateSplit(clientX: number, clientY: number) {
  const el = containerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const angle = ((rotation.value % 360) + 360) % 360
  let percent: number
  if (angle === 0 || angle === 180) {
    percent = ((clientX - rect.left) / Math.max(1, rect.width)) * 100
    if (angle === 180) percent = 100 - percent
  } else {
    percent = ((clientY - rect.top) / Math.max(1, rect.height)) * 100
    if (angle === 270) percent = 100 - percent
  }
  split.value = Math.min(98, Math.max(2, percent))
}

function onPointerDown(e: PointerEvent) {
  dragging = true
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  updateSplit(e.clientX, e.clientY)
}

function onPointerMove(e: PointerEvent) {
  if (dragging) updateSplit(e.clientX, e.clientY)
}

function onPointerUp() {
  dragging = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

/** 预览打开时锁定页面滚动，避免背景滚动条出现 */
let bodyLocked = false
let previousBodyOverflow = ''
function setBodyLock(locked: boolean) {
  if (locked === bodyLocked) return
  if (locked) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousBodyOverflow
  }
  bodyLocked = locked
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  setBodyLock(false)
})

/** 关闭按钮引用：打开时聚焦，Tab 焦点保持在弹层内 */
const closeBtnRef = ref<HTMLButtonElement | null>(null)
watch(
  () => props.task,
  async (task, previous) => {
    setBodyLock(Boolean(task))
    if (task) {
      // 切换到另一张图片时复位视图；同一任务出结果时保留当前缩放/旋转
      if (previous?.id !== task.id) {
        scale.value = 1
        rotation.value = 0
      }
      await nextTick()
      closeBtnRef.value?.focus()
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="task"
        role="dialog"
        aria-modal="true"
        :aria-label="t('preview.dialog')"
        class="scrollbar-none fixed inset-0 z-50 overflow-auto bg-black/80"
        @click.self="emit('close')"
      >
        <div
          class="flex min-h-full w-full items-center justify-center p-6"
          @click.self="emit('close')"
        >
          <figure class="flex max-w-full flex-col items-center gap-3">
            <!-- 对比模式：左原图 / 右结果，拖动分界线 -->
            <div
              v-if="isCompare"
              ref="containerRef"
              class="relative max-h-[78vh] max-w-[90vw] touch-none overflow-hidden rounded-lg shadow-2xl select-none transition-transform duration-200"
              :class="compareCursor"
              :style="[compareStyle, mediaStyle]"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="onPointerUp"
            >
              <img
                :src="task.sourceUrl"
                :alt="`${displayName} ${t('preview.before')}`"
                class="pointer-events-none absolute inset-0 h-full w-full object-contain"
                draggable="false"
              />
              <div
                class="absolute inset-0 overflow-hidden"
                :style="{ clipPath: `inset(0 0 0 ${split}%)` }"
              >
                <img
                  :src="task.resultUrl!"
                  :alt="`${displayName} ${t('preview.after')}`"
                  class="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  draggable="false"
                />
              </div>

              <!-- 分界线 -->
              <div class="pointer-events-none absolute inset-y-0" :style="{ left: `${split}%` }">
                <div class="h-full w-0.5 -translate-x-1/2 bg-white/90 shadow-sm"></div>
                <div
                  class="absolute top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-gray-700 shadow-lg"
                >
                  <ChevronsLeftRight :size="16" />
                </div>
              </div>

              <!-- 标签 -->
              <span
                class="absolute left-2 top-2 rounded-md bg-black/50 px-2 py-0.5 text-xs text-white"
              >
                {{ t('preview.before') }}
              </span>
              <span
                class="absolute right-2 top-2 rounded-md bg-black/50 px-2 py-0.5 text-xs text-white"
              >
                {{ t('preview.after') }}
              </span>
            </div>

            <!-- 普通模式：单图 -->
            <img
              v-else-if="previewSrc"
              :src="previewSrc"
              :alt="displayName"
              class="max-h-[82vh] max-w-[90vw] rounded-lg object-contain shadow-2xl transition-transform duration-200"
              :style="mediaStyle"
            />
            <div v-else class="flex flex-col items-center gap-3 text-sm text-white/70">
              <LoaderCircle :size="28" class="animate-spin" />
              <span>{{ t('preview.generating') }}</span>
            </div>

            <figcaption class="text-sm text-white/80">
              {{ displayName }}
              <template v-if="displaySize">
                · {{ displaySize.width }}×{{ displaySize.height }}
              </template>
              <template v-if="isCompare"> · {{ t('preview.hint') }}</template>
            </figcaption>
          </figure>
        </div>

        <button
          ref="closeBtnRef"
          type="button"
          class="fixed top-4 right-4 z-10 rounded-full bg-black/50 p-2 text-white transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          :aria-label="t('preview.close')"
          @click="emit('close')"
        >
          <X :size="20" />
        </button>

        <!-- 缩放与旋转 -->
        <div
          class="fixed bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-2 py-1.5 text-white shadow-lg backdrop-blur"
        >
          <button
            type="button"
            :disabled="scale <= MIN_SCALE"
            class="rounded-full p-2 transition hover:bg-white/15 disabled:opacity-40"
            :aria-label="t('preview.zoomOut')"
            :title="t('preview.zoomOut')"
            @click="zoom(-0.25)"
          >
            <ZoomOut :size="18" />
          </button>
          <span class="min-w-12 text-center text-xs font-medium tabular-nums">
            {{ zoomPercent }}%
          </span>
          <button
            type="button"
            :disabled="scale >= MAX_SCALE"
            class="rounded-full p-2 transition hover:bg-white/15 disabled:opacity-40"
            :aria-label="t('preview.zoomIn')"
            :title="t('preview.zoomIn')"
            @click="zoom(0.25)"
          >
            <ZoomIn :size="18" />
          </button>
          <span class="mx-1 h-5 w-px bg-white/25"></span>
          <button
            type="button"
            class="rounded-full p-2 transition hover:bg-white/15"
            :aria-label="t('preview.rotate')"
            :title="t('preview.rotate')"
            @click="rotate"
          >
            <RotateCw :size="18" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
