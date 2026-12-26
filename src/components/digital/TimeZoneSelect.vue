<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Search } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { selectAllOnFocus } from '@/utils/office/common'

const props = defineProps<{
  modelValue: string
  options: string[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const { t, locale } = useI18n()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const searchRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const query = ref('')
const activeIndex = ref(0)

interface DisplayNamesInstance {
  of(code: string): string | undefined
}
type DisplayNamesConstructor = new (
  locales: string[],
  options: { type: 'timeZone' },
) => DisplayNamesInstance

const displayNames = computed(() => {
  // 部分 TypeScript 版本的 DisplayNamesType 尚未包含 timeZone，运行时支持即可
  const Constructor = (
    Intl as unknown as { DisplayNames?: DisplayNamesConstructor }
  ).DisplayNames
  if (!Constructor) return null
  try {
    return new Constructor([locale.value === 'zh' ? 'zh-CN' : 'en'], { type: 'timeZone' })
  } catch {
    return null
  }
})

function localizedName(zone: string): string {
  try {
    const name = displayNames.value?.of(zone)
    return name && name !== zone ? name : ''
  } catch {
    return ''
  }
}

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.options
  return props.options.filter(
    (zone) =>
      zone.toLowerCase().includes(keyword) ||
      localizedName(zone).toLowerCase().includes(keyword),
  )
})

watch(query, () => {
  activeIndex.value = 0
})

watch(filtered, () => {
  if (activeIndex.value >= filtered.value.length) activeIndex.value = 0
})

function open() {
  if (isOpen.value) return
  isOpen.value = true
  query.value = ''
  const index = props.options.indexOf(props.modelValue)
  activeIndex.value = index >= 0 ? index : 0
  void nextTick(() => {
    searchRef.value?.focus()
    scrollActive()
  })
}

function close(focusTrigger = false) {
  if (!isOpen.value) return
  isOpen.value = false
  if (focusTrigger) void nextTick(() => triggerRef.value?.focus())
}

function choose(zone: string) {
  emit('update:modelValue', zone)
  close(true)
}

function scrollActive() {
  const active = listRef.value?.querySelector<HTMLElement>('[data-active="true"]')
  active?.scrollIntoView({ block: 'nearest' })
}

function move(step: number) {
  if (!filtered.value.length) return
  activeIndex.value =
    (activeIndex.value + step + filtered.value.length) % filtered.value.length
  void nextTick(scrollActive)
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!isOpen.value) return
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) close()
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown))
</script>

<template>
  <div ref="rootRef" class="relative">
    <button
      ref="triggerRef"
      type="button"
      class="flex w-full items-center justify-between gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-sm shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      @click="isOpen ? close() : open()"
      @keydown.down.prevent="open()"
    >
      <span class="truncate font-mono">{{ modelValue }}</span>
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
        class="absolute top-full left-0 z-50 mt-1 w-full overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900"
      >
        <div class="relative border-b border-gray-100 p-2 dark:border-gray-800">
          <Search
            :size="14"
            class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-gray-400"
          />
          <input
            ref="searchRef"
            v-model="query"
            type="text"
            spellcheck="false"
            :placeholder="t('digital.timezone.search')"
            class="w-full rounded border border-gray-200 bg-gray-50 py-1.5 pr-2 pl-7 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="filtered[activeIndex] && choose(filtered[activeIndex])"
            @keydown.esc.prevent="close(true)"
          />
        </div>

        <div ref="listRef" class="scrollbar-none max-h-64 overflow-auto py-1" role="listbox">
          <button
            v-for="(zone, index) in filtered"
            :key="zone"
            type="button"
            role="option"
            :aria-selected="zone === modelValue"
            :data-active="index === activeIndex ? 'true' : undefined"
            class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors"
            :class="[
              zone === modelValue
                ? 'text-indigo-700 dark:text-indigo-300'
                : 'text-gray-700 dark:text-gray-300',
              index === activeIndex
                ? 'bg-gray-100 dark:bg-gray-800'
                : 'hover:bg-gray-200 dark:hover:bg-gray-700',
            ]"
            @mouseenter="activeIndex = index"
            @click="choose(zone)"
          >
            <span class="truncate font-mono text-sm">{{ zone }}</span>
            <span class="flex shrink-0 items-center gap-2">
              <span class="max-w-[120px] truncate text-xs text-gray-400">
                {{ localizedName(zone) }}
              </span>
              <Check v-if="zone === modelValue" :size="14" />
            </span>
          </button>
          <p v-if="!filtered.length" class="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
            {{ t('digital.timezone.empty') }}
          </p>
        </div>
      </div>
    </Transition>
  </div>
</template>
