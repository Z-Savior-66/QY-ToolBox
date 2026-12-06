<script setup lang="ts" generic="T extends string">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: T
    options: { value: T; label: string; title?: string }[]
    disabled?: boolean
    /** 默认撑满容器；内容较多、需要按文案自适应宽度时传 false */
    fullWidth?: boolean
  }>(),
  { disabled: false, fullWidth: true },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: T): void
}>()

/** 选中项下标，用于定位滑块；未匹配时隐藏滑块 */
const activeIndex = computed(() =>
  props.options.findIndex((option) => option.value === props.modelValue),
)

const rootRef = ref<HTMLElement | null>(null)
const buttonRefs = ref<HTMLButtonElement[]>([])
const sliderOffset = ref(0)
const sliderWidth = ref(0)
let resizeObserver: ResizeObserver | null = null

/** 按实际按钮位置定位滑块，避免选项文案长短不一时错位 */
function updateSlider() {
  const button = buttonRefs.value[activeIndex.value]
  if (!button) return
  sliderOffset.value = button.offsetLeft - 3
  sliderWidth.value = button.offsetWidth
}

watch(
  () => [props.modelValue, props.options.length],
  () => void nextTick(updateSlider),
  { flush: 'post' },
)

onMounted(() => {
  updateSlider()
  resizeObserver = new ResizeObserver(updateSlider)
  if (rootRef.value) resizeObserver.observe(rootRef.value)
})

onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <div
    ref="rootRef"
    class="relative rounded-lg bg-gray-100 p-[3px] dark:bg-gray-800"
    :class="fullWidth ? 'flex w-full' : 'inline-flex'"
  >
    <span
      v-if="activeIndex !== -1 && sliderWidth > 0"
      aria-hidden="true"
      class="pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] rounded-md bg-white shadow-sm transition-[transform,width] duration-200 ease-out motion-reduce:transition-none dark:bg-gray-700"
      :style="{
        width: `${sliderWidth}px`,
        transform: `translateX(${sliderOffset}px)`,
      }"
    ></span>
    <button
      v-for="(option, index) in options"
      :key="option.value"
      :ref="(el) => {
        if (el) buttonRefs[index] = el as HTMLButtonElement
      }"
      type="button"
      :disabled="disabled"
      :title="option.title"
      class="relative z-10 rounded-md py-1.5 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50"
      :class="[
        fullWidth ? 'flex-1 px-2' : 'px-3',
        option.value === modelValue
          ? 'text-indigo-700 dark:text-indigo-300'
          : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200',
      ]"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
