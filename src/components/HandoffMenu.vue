<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { ChevronDown, LoaderCircle, Send } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { TOOL_ENTRY_MAP } from '@/utils/toolIndex'
import {
  getHandoffTargets,
  sendToolHandoff,
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'

const props = withDefaults(
  defineProps<{
    /** 来源工具 ID，与 ToolEntry.id 一致 */
    source: string
    /** 当前产物描述；为 null 或无兼容目标时不渲染 */
    meta: HandoffMeta | null
    /** 点击目标工具时才构造载荷，加载大文件或编码的开销不发生在渲染阶段 */
    build: () => HandoffInit | Promise<HandoffInit>
    compact?: boolean
  }>(),
  { compact: false },
)

const { t } = useI18n()

interface MenuItem {
  id: string
  label: string
  icon: Component
}

const items = computed<MenuItem[]>(() =>
  getHandoffTargets(props.source, props.meta).flatMap((option) => {
    const entry = TOOL_ENTRY_MAP.get(option.target)
    if (!entry) return []
    return [{ id: option.target, label: t(entry.labelKey), icon: entry.icon }]
  }),
)

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
const busy = ref(false)
const failed = ref(false)
let failTimer: number | undefined

function clearFailTimer() {
  if (failTimer) {
    window.clearTimeout(failTimer)
    failTimer = undefined
  }
}

function toggle() {
  if (busy.value) return
  if (!open.value) failed.value = false
  open.value = !open.value
}

async function choose(targetId: string) {
  if (busy.value) return
  open.value = false
  failed.value = false
  busy.value = true
  try {
    const init = await props.build()
    if (!sendToolHandoff(targetId, init, props.source)) failed.value = true
  } catch (error) {
    console.error('[handoff] 发送失败', error)
    failed.value = true
  } finally {
    busy.value = false
  }
  if (failed.value) {
    clearFailTimer()
    failTimer = window.setTimeout(() => (failed.value = false), 2500)
  }
}

function onPointerDown(event: PointerEvent) {
  if (!open.value) return
  const root = rootRef.value
  if (root && event.target instanceof Node && root.contains(event.target)) return
  open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
}

watch(
  () => items.value.length,
  (length) => {
    if (!length) open.value = false
  },
)

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
  clearFailTimer()
})
</script>

<template>
  <div v-if="items.length" ref="rootRef" class="relative inline-flex flex-col items-end">
    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white font-medium text-gray-700 transition hover:bg-gray-200 disabled:cursor-wait disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
      :class="compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm'"
      :title="t('handoff.hint')"
      aria-haspopup="menu"
      :aria-expanded="open"
      :disabled="busy"
      @click="toggle"
    >
      <LoaderCircle v-if="busy" :size="compact ? 13 : 14" class="animate-spin" />
      <Send v-else :size="compact ? 13 : 14" />
      <span>{{ busy ? t('handoff.preparing') : t('handoff.sendTo') }}</span>
      <ChevronDown
        v-if="!busy"
        :size="compact ? 12 : 13"
        class="text-gray-400 transition"
        :class="open ? 'rotate-180' : ''"
      />
    </button>

    <div
      v-if="open"
      role="menu"
      :aria-label="t('handoff.menu')"
      class="absolute top-full right-0 z-40 mt-1 max-h-72 w-52 overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-700 dark:bg-gray-800"
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-gray-700 transition hover:bg-gray-100 focus-visible:bg-gray-100 focus-visible:outline-none dark:text-gray-200 dark:hover:bg-gray-700 dark:focus-visible:bg-gray-700"
        @click="choose(item.id)"
      >
        <component :is="item.icon" :size="15" class="shrink-0 text-gray-500 dark:text-gray-400" />
        <span class="truncate">{{ item.label }}</span>
      </button>
    </div>

    <p
      v-if="failed"
      role="alert"
      class="absolute top-full right-0 z-30 mt-1 rounded-md bg-red-50 px-2 py-1 text-xs whitespace-nowrap text-red-600 shadow-sm dark:bg-red-950 dark:text-red-400"
    >
      {{ t('handoff.failed') }}
    </p>
  </div>
</template>
