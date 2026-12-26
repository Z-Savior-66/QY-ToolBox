<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'

interface SelectOption {
  value: string | number
  label: string
}

const props = defineProps<{
  modelValue: string | number
  options: SelectOption[]
  disabled?: boolean
  id?: string
  ariaLabel?: string
  /** 紧凑尺寸，用于与相邻的小按钮对齐 */
  size?: 'sm' | 'md'
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void
}>()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const isOpen = ref(false)
const activeIndex = ref(-1)

const selectedLabel = computed(
  () => props.options.find((option) => option.value === props.modelValue)?.label ?? '',
)

function open() {
  if (props.disabled || isOpen.value) return
  isOpen.value = true
  activeIndex.value = Math.max(
    0,
    props.options.findIndex((option) => option.value === props.modelValue),
  )
}

function close(focusTrigger = false) {
  if (!isOpen.value) return
  isOpen.value = false
  if (focusTrigger) nextTick(() => triggerRef.value?.focus())
}

function toggle() {
  if (isOpen.value) close()
  else open()
}

function choose(option: SelectOption) {
  emit('update:modelValue', option.value)
  close(true)
}

function onDocPointerDown(e: PointerEvent) {
  if (!isOpen.value) return
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) close()
}

function onDocKeydown(e: KeyboardEvent) {
  if (!isOpen.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    close(true)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % props.options.length
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + props.options.length) % props.options.length
  } else if (e.key === 'Home') {
    e.preventDefault()
    activeIndex.value = 0
  } else if (e.key === 'End') {
    e.preventDefault()
    activeIndex.value = props.options.length - 1
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const option = props.options[activeIndex.value]
    if (option) choose(option)
  }
}

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) close()
  },
)

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown)
  document.addEventListener('keydown', onDocKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown)
  document.removeEventListener('keydown', onDocKeydown)
})
</script>

<template>
  <div ref="rootRef" class="relative">
    <button
      :id="id"
      ref="triggerRef"
      type="button"
      :disabled="disabled"
      class="flex w-full items-center justify-between gap-2 rounded-md border border-gray-300 bg-white text-left shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      :class="size === 'sm' ? 'px-2 py-1 text-sm' : 'px-3 py-2 text-sm'"
      :aria-label="ariaLabel"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      @click="toggle"
      @keydown.down.prevent="open()"
    >
      <span class="truncate">{{ selectedLabel }}</span>
      <ChevronDown
        :size="16"
        class="shrink-0 text-gray-500 transition-transform duration-200"
        :class="{ 'rotate-180': isOpen }"
      />
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="isOpen"
        class="scrollbar-none absolute top-full left-0 z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-900"
        role="listbox"
      >
        <button
          v-for="(option, index) in options"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="option.value === modelValue"
          class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors"
          :class="[
            option.value === modelValue
              ? 'text-indigo-700 dark:text-indigo-300'
              : 'text-gray-700 dark:text-gray-300',
            index === activeIndex
              ? 'bg-gray-100 dark:bg-gray-800'
              : 'hover:bg-gray-200 dark:hover:bg-gray-700',
          ]"
          @mouseenter="activeIndex = index"
          @click="choose(option)"
        >
          <span class="truncate">{{ option.label }}</span>
          <Check v-if="option.value === modelValue" :size="14" class="shrink-0" />
        </button>
      </div>
    </Transition>
  </div>
</template>
