<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import alipayQr from '@/assets/donate/alipay.jpg'
import wechatQr from '@/assets/donate/wechat.jpg'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()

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

// 提前下载收款码，避免打开弹窗时才发起请求
const preloadedImages: HTMLImageElement[] = []

function preloadQrCodes() {
  for (const src of [alipayQr, wechatQr]) {
    const image = new Image()
    image.decoding = 'async'
    image.src = src
    preloadedImages.push(image)
  }
}

onMounted(() => {
  preloadQrCodes()
  document.addEventListener('keydown', onKeydown)
})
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
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sponsor-title"
          class="max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 shadow-xl dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2
                id="sponsor-title"
                class="text-[22px] font-semibold text-gray-900 dark:text-gray-100"
              >
                {{ t('nav.sponsor') }}
              </h2>
              <p class="mt-1 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                {{ t('sponsor.lead') }}
              </p>
            </div>
            <button
              ref="closeRef"
              type="button"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              :aria-label="t('common.close')"
              @click="close"
            >
              <X :size="16" />
            </button>
          </div>

          <div class="mt-4 grid gap-3 md:grid-cols-2">
            <a
              :href="alipayQr"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('sponsor.viewOriginal')"
              class="block cursor-zoom-in"
            >
              <img
                :src="alipayQr"
                :alt="t('sponsor.alipayAlt')"
                class="mx-auto h-auto w-full rounded-lg border border-gray-200 md:h-[340px] md:w-auto lg:h-[400px] dark:border-gray-700"
              />
            </a>
            <a
              :href="wechatQr"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('sponsor.viewOriginal')"
              class="block cursor-zoom-in"
            >
              <img
                :src="wechatQr"
                :alt="t('sponsor.wechatAlt')"
                class="mx-auto h-auto w-full rounded-lg border border-gray-200 md:h-[340px] md:w-auto lg:h-[400px] dark:border-gray-700"
              />
            </a>
          </div>

          <p
            class="mt-4 rounded-lg bg-gray-100/70 px-3 py-2 text-center text-sm leading-relaxed text-gray-500 dark:bg-gray-800/60 dark:text-gray-400"
          >
            {{ t('sponsor.notice') }}
          </p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
