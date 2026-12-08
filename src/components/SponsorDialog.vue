<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import type { Theme } from '@/composables/useTheme'
import { DONATE_URL } from '@/utils/donate'

const props = defineProps<{
  open: boolean
  theme: Theme
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()

// 二维码仍由独立 Worker 渲染，主站只负责嵌入，避免收款内容进入前端构建
const src = computed(() => `${DONATE_URL}?embed=1&theme=${props.theme}`)

const closeRef = ref<HTMLButtonElement | null>(null)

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

function close() {
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) close()
}

watch(
  () => props.open,
  (open) => {
    setBodyLock(open)
    if (open) closeRef.value?.focus()
  },
)

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  setBodyLock(false)
})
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
        v-if="open"
        class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-950/50 p-4"
        @click.self="close"
      >
        <div
          role="dialog"
          aria-modal="true"
          :aria-label="t('nav.sponsor')"
          class="relative h-[min(85vh,680px)] w-full max-w-xl overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl sm:h-[412px] dark:border-gray-700 dark:bg-gray-900"
        >
          <button
            ref="closeRef"
            type="button"
            class="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm transition hover:bg-gray-100 hover:text-gray-700 dark:bg-gray-900/90 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
            :aria-label="t('common.close')"
            @click="close"
          >
            <X :size="16" />
          </button>
          <iframe
            :src="src"
            :title="t('nav.sponsor')"
            sandbox=""
            referrerpolicy="no-referrer"
            class="h-full w-full"
          ></iframe>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
