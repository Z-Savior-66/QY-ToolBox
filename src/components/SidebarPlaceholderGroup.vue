<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { moveListboxFocus } from '@/utils/listboxKeyboard'
import type { PlaceholderFeature, PlaceholderGroup } from '@/utils/placeholderGroups'

interface MenuTransition {
  beforeEnter: (el: Element) => void
  enter: (el: Element, done: () => void) => void
  beforeLeave: (el: Element) => void
  leave: (el: Element, done: () => void) => void
}

defineProps<{
  group: PlaceholderGroup
  open: boolean
  menuTransition: MenuTransition
  scrolled?: boolean
}>()

const emit = defineEmits<{
  toggle: [key: string]
  feature: [feature: PlaceholderFeature]
}>()

const { t } = useI18n()
</script>

<template>
  <div>
    <div class="sticky top-0 z-10 bg-white dark:bg-gray-900">
<button
      type="button"
      class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
      :class="
        open
          ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300 dark:hover:bg-indigo-900'
          : 'bg-white text-gray-500 hover:bg-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-700'
      "
      :style="{
        borderBottomLeftRadius: open && scrolled ? '0' : undefined,
        borderBottomRightRadius: open && scrolled ? '0' : undefined,
      }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="emit('toggle', group.key)"
    >
      <component :is="group.icon" :size="18" />
      <span class="flex-1 truncate">{{ t(group.labelKey) }}</span>
      <span
        class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
      >
        {{ t('nav.soon') }}
      </span>
      <ChevronDown
        :size="16"
        class="shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': open }"
      />
    </button>
</div>

    <Transition
      :css="false"
      @before-enter="menuTransition.beforeEnter"
      @enter="menuTransition.enter"
      @before-leave="menuTransition.beforeLeave"
      @leave="menuTransition.leave"
    >
      <div v-if="open" class="overflow-hidden">
        <div class="h-1"></div>
        <div
          class="relative w-full rounded-lg border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800"
          role="listbox"
          @keydown="moveListboxFocus"
        >
          <button
            v-for="feature in group.features"
            :key="feature.key"
            type="button"
            role="option"
            :aria-selected="false"
            class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-gray-500 transition-colors hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700"
            @click="emit('feature', feature)"
          >
            <component :is="feature.icon" :size="18" />
            <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
