<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { X, ChevronsLeftRight } from 'lucide-vue-next'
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

/** 对比分界位置（百分比，左侧为原图，右侧为处理后） */
const split = ref(50)
const containerRef = ref<HTMLElement | null>(null)
let dragging = false

/** 对比容器的宽高比（以结果尺寸为准） */
const compareStyle = computed(() => {
  const w = props.task?.resultWidth || 1
  const h = props.task?.resultHeight || 1
  return {
    aspectRatio: `${w} / ${h}`,
    width: `min(90vw, calc(78vh * ${w / h}))`,
  }
})

function updateSplit(clientX: number) {
  const el = containerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const percent = ((clientX - rect.left) / rect.width) * 100
  split.value = Math.min(98, Math.max(2, percent))
}

function onPointerDown(e: PointerEvent) {
  dragging = true
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  updateSplit(e.clientX)
}

function onPointerMove(e: PointerEvent) {
  if (dragging) updateSplit(e.clientX)
}

function onPointerUp() {
  dragging = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

/** 关闭按钮引用：打开时聚焦，Tab 焦点保持在弹层内 */
const closeBtnRef = ref<HTMLButtonElement | null>(null)
watch(
  () => props.task,
  async (task) => {
    if (task) {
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
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
        @click.self="emit('close')"
        @keydown.tab.prevent="closeBtnRef?.focus()"
      >
        <button
          ref="closeBtnRef"
          type="button"
          class="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
          :aria-label="t('preview.close')"
          @click="emit('close')"
        >
          <X :size="20" />
        </button>

        <figure class="flex max-h-full max-w-full flex-col items-center gap-3">
          <!-- 对比模式：左原图 / 右结果，拖动分界线 -->
          <div
            v-if="isCompare"
            ref="containerRef"
            class="relative max-h-[78vh] max-w-[90vw] cursor-ew-resize touch-none overflow-hidden rounded-lg shadow-2xl select-none"
            :style="compareStyle"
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
              <div class="h-full w-0.5 -translate-x-1/2 bg-white/90 shadow"></div>
              <div
                class="absolute top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-gray-700 shadow-lg"
              >
                <ChevronsLeftRight :size="16" />
              </div>
            </div>

            <!-- 标签 -->
            <span class="absolute left-2 top-2 rounded bg-black/50 px-2 py-0.5 text-xs text-white">
              {{ t('preview.before') }}
            </span>
            <span class="absolute right-2 top-2 rounded bg-black/50 px-2 py-0.5 text-xs text-white">
              {{ t('preview.after') }}
            </span>
          </div>

          <!-- 普通模式：单图 -->
          <img
            v-else
            :src="task.resultUrl ?? task.sourceUrl"
            :alt="displayName"
            class="max-h-[82vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
          />

          <figcaption class="text-sm text-white/80">
            {{ displayName }}
            <template v-if="task.status === 'done' && task.resultWidth">
              · {{ task.resultWidth }}×{{ task.resultHeight }}
            </template>
            <template v-else-if="task.sourceWidth">
              · {{ task.sourceWidth }}×{{ task.sourceHeight }}
            </template>
            <template v-if="isCompare"> · {{ t('preview.hint') }}</template>
          </figcaption>
        </figure>
      </div>
    </Transition>
  </Teleport>
</template>
