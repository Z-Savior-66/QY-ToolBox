<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

export interface Region {
  x: number
  y: number
  width: number
  height: number
}

type Handle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const props = withDefaults(
  defineProps<{
    modelValue: Region
    /** 媒体宽高比，用于避开 letterbox 黑边；不传则铺满容器 */
    aspectRatio?: number
    disabled?: boolean
    /** 最小尺寸（相对内容区域的比例） */
    minSize?: number
  }>(),
  { minSize: 0.05, aspectRatio: 0 },
)

const emit = defineEmits<{
  'update:modelValue': [region: Region]
}>()

const rootRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const size = reactive({ width: 0, height: 0 })
let observer: ResizeObserver | null = null

const contentStyle = computed(() => {
  const containerWidth = size.width
  const containerHeight = size.height
  if (!containerWidth || !containerHeight) return { left: '0px', top: '0px', width: '100%', height: '100%' }
  const ratio = props.aspectRatio
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) {
    return { left: '0px', top: '0px', width: `${containerWidth}px`, height: `${containerHeight}px` }
  }
  const containerRatio = containerWidth / containerHeight
  if (containerRatio > ratio) {
    const width = containerHeight * ratio
    return {
      left: `${(containerWidth - width) / 2}px`,
      top: '0px',
      width: `${width}px`,
      height: `${containerHeight}px`,
    }
  }
  const height = containerWidth / ratio
  return {
    left: '0px',
    top: `${(containerHeight - height) / 2}px`,
    width: `${containerWidth}px`,
    height: `${height}px`,
  }
})

const boxStyle = computed(() => ({
  left: `${props.modelValue.x * 100}%`,
  top: `${props.modelValue.y * 100}%`,
  width: `${props.modelValue.width * 100}%`,
  height: `${props.modelValue.height * 100}%`,
}))

function measure() {
  const el = rootRef.value
  if (!el) return
  size.width = el.clientWidth
  size.height = el.clientHeight
}

onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    observer = new ResizeObserver(measure)
    observer.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  stopDrag()
})

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

interface DragState {
  handle: Handle
  startX: number
  startY: number
  region: Region
  rect: DOMRect
}

let drag: DragState | null = null

function beginDrag(event: PointerEvent, handle: Handle) {
  if (props.disabled || event.button !== 0) return
  const rect = contentRef.value?.getBoundingClientRect()
  if (!rect || !rect.width || !rect.height) return
  event.preventDefault()
  event.stopPropagation()
  drag = {
    handle,
    startX: event.clientX,
    startY: event.clientY,
    region: { ...props.modelValue },
    rect,
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', stopDrag)
  window.addEventListener('pointercancel', stopDrag)
}

function onPointerMove(event: PointerEvent) {
  if (!drag) return
  const dx = (event.clientX - drag.startX) / drag.rect.width
  const dy = (event.clientY - drag.startY) / drag.rect.height
  const min = Math.max(0.01, Math.min(0.5, props.minSize))
  const start = drag.region
  let left = start.x
  let top = start.y
  let right = start.x + start.width
  let bottom = start.y + start.height

  if (drag.handle === 'move') {
    const x = clamp(start.x + dx, 0, 1 - start.width)
    const y = clamp(start.y + dy, 0, 1 - start.height)
    emit('update:modelValue', { x, y, width: start.width, height: start.height })
    return
  }

  if (drag.handle.includes('w')) left = clamp(start.x + dx, 0, right - min)
  if (drag.handle.includes('e')) right = clamp(right + dx, left + min, 1)
  if (drag.handle.includes('n')) top = clamp(start.y + dy, 0, bottom - min)
  if (drag.handle.includes('s')) bottom = clamp(bottom + dy, top + min, 1)

  emit('update:modelValue', {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  })
}

function stopDrag() {
  drag = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', stopDrag)
  window.removeEventListener('pointercancel', stopDrag)
}

const handles: { key: Handle; class: string; cursor: string }[] = [
  { key: 'nw', class: '-left-1.5 -top-1.5', cursor: 'nwse-resize' },
  { key: 'n', class: 'left-1/2 -top-1.5 -translate-x-1/2', cursor: 'ns-resize' },
  { key: 'ne', class: '-right-1.5 -top-1.5', cursor: 'nesw-resize' },
  { key: 'e', class: '-right-1.5 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { key: 'se', class: '-right-1.5 -bottom-1.5', cursor: 'nwse-resize' },
  { key: 's', class: 'left-1/2 -bottom-1.5 -translate-x-1/2', cursor: 'ns-resize' },
  { key: 'sw', class: '-left-1.5 -bottom-1.5', cursor: 'nesw-resize' },
  { key: 'w', class: '-left-1.5 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
]
</script>

<template>
  <div ref="rootRef" class="pointer-events-none absolute inset-0 select-none">
    <div ref="contentRef" class="pointer-events-none absolute" :style="contentStyle">
      <div
        class="pointer-events-auto absolute touch-none cursor-move border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
        :style="boxStyle"
        @pointerdown="beginDrag($event, 'move')"
      >
        <div class="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/35"></div>
        <div class="pointer-events-none absolute inset-y-0 right-1/3 w-px bg-white/35"></div>
        <div class="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/35"></div>
        <div class="pointer-events-none absolute inset-x-0 bottom-1/3 h-px bg-white/35"></div>
        <span
          v-for="handle in handles"
          :key="handle.key"
          class="absolute h-3 w-3 rounded-sm border border-gray-400 bg-white shadow-sm"
          :class="handle.class"
          :style="{ cursor: handle.cursor }"
          @pointerdown.stop="beginDrag($event, handle.key)"
        ></span>
      </div>
    </div>
  </div>
</template>
