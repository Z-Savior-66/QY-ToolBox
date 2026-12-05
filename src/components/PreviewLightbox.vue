<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RotateCw, X, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{
  src: string | null
  label?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()
const closeRef = ref<HTMLButtonElement | null>(null)

/** 缩放比例与旋转角度 */
const MIN_SCALE = 0.25
const MAX_SCALE = 4
const scale = ref(1)
const rotation = ref(0)
const zoomPercent = computed(() => Math.round(scale.value * 100))

function zoom(delta: number) {
  scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((scale.value + delta) * 100) / 100))
}

function rotate() {
  rotation.value = (rotation.value + 90) % 360
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.src) emit('close')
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

watch(
  () => props.src,
  async (src) => {
    setBodyLock(Boolean(src))
    if (src) {
      scale.value = 1
      rotation.value = 0
      await nextTick()
      closeRef.value?.focus()
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="src"
        class="scrollbar-none fixed inset-0 z-[60] overflow-auto bg-black/70"
        role="dialog"
        aria-modal="true"
        :aria-label="label ?? t('preview.dialog')"
        @click.self="emit('close')"
      >
        <div
          class="flex min-h-full w-full items-center justify-center p-6"
          @click.self="emit('close')"
        >
          <img
            :src="src"
            :alt="label ?? t('preview.dialog')"
            class="checkerboard block max-h-[85vh] max-w-[90vw] rounded-lg object-contain shadow-2xl transition-transform duration-200"
            :style="{ zoom: scale, transform: `rotate(${rotation}deg)` }"
          />
        </div>

        <button
          ref="closeRef"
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
          <span class="min-w-12 text-center text-xs font-medium tabular-nums">{{ zoomPercent }}%</span>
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
