<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue'
import { X } from 'lucide-vue-next'
import type { ImageTask } from '@/types'

defineProps<{
  task: ImageTask
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
      @click.self="emit('close')"
    >
      <button
        type="button"
        class="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
        aria-label="关闭预览"
        @click="emit('close')"
      >
        <X :size="20" />
      </button>

      <figure class="flex max-h-full max-w-full flex-col items-center gap-3">
        <img
          :src="task.resultUrl ?? task.sourceUrl"
          :alt="task.file.name"
          class="max-h-[82vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
        />
        <figcaption class="text-sm text-white/80">
          {{ task.file.name }}
          <template v-if="task.status === 'done' && task.resultWidth">
            · {{ task.resultWidth }}×{{ task.resultHeight }}
          </template>
          <template v-else-if="task.sourceWidth">
            · {{ task.sourceWidth }}×{{ task.sourceHeight }}
          </template>
        </figcaption>
      </figure>
    </div>
  </Teleport>
</template>
