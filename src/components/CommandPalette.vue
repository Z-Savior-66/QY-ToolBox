<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Fuse from 'fuse.js'
import { Clock3, Search, Star, X } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import {
  GROUP_LABEL_KEYS,
  TOOL_ENTRIES,
  TOOL_ENTRY_MAP,
  type ToolEntry,
} from '@/utils/toolIndex'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; select: [entry: ToolEntry] }>()

const { t } = useI18n()

const FAVORITES_KEY = 'qingyan-toolbox:favorites'
const RECENT_KEY = 'qingyan-toolbox:recent'

const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const favorites = ref<string[]>(readList(FAVORITES_KEY))
const recent = ref<string[]>(readList(RECENT_KEY))

function readList(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

function writeList(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // 存储不可用时忽略
  }
}

const favoriteEntries = computed(() =>
  favorites.value.map((id) => TOOL_ENTRY_MAP.get(id)).filter(Boolean) as ToolEntry[],
)
const recentEntries = computed(() =>
  recent.value
    .filter((id) => !favorites.value.includes(id))
    .map((id) => TOOL_ENTRY_MAP.get(id))
    .filter(Boolean) as ToolEntry[],
)

const docs = computed(() =>
  TOOL_ENTRIES.map((item) => ({
    entry: item,
    label: t(item.labelKey),
    desc: item.descKey ? t(item.descKey) : '',
    groupLabel: t(GROUP_LABEL_KEYS[item.group]),
    keywords: item.keywords,
  })),
)

const fuse = computed(
  () =>
    new Fuse(docs.value, {
      keys: [
        { name: 'label', weight: 0.6 },
        { name: 'desc', weight: 0.2 },
        { name: 'keywords', weight: 0.15 },
        { name: 'groupLabel', weight: 0.05 },
      ],
      threshold: 0.38,
      ignoreLocation: true,
      minMatchCharLength: 1,
    }),
)

interface Row {
  entry: ToolEntry
  groupLabel: string
  section?: string
}

const rows = computed<Row[]>(() => {
  const text = query.value.trim()
  if (text) {
    const favoriteIds = new Set(favorites.value)
    const favoriteRows: Row[] = []
    const otherRows: Row[] = []
    for (const result of fuse.value.search(text)) {
      const row: Row = {
        entry: result.item.entry,
        groupLabel: result.item.groupLabel,
      }
      if (favoriteIds.has(row.entry.id)) favoriteRows.push(row)
      else otherRows.push(row)
    }
    if (favoriteRows.length) {
      for (const row of favoriteRows) row.section = t('search.favorites')
      for (const row of otherRows) row.section = t('search.allTools')
    }
    return [...favoriteRows, ...otherRows].slice(0, 40)
  }

  const list: Row[] = []
  const seen = new Set<string>()
  const hasSections = favoriteEntries.value.length > 0 || recentEntries.value.length > 0
  const push = (entry: ToolEntry, section: string) => {
    if (seen.has(entry.id)) return
    seen.add(entry.id)
    list.push({ entry, groupLabel: t(GROUP_LABEL_KEYS[entry.group]), section })
  }
  for (const entry of favoriteEntries.value) push(entry, t('search.favorites'))
  for (const entry of recentEntries.value) push(entry, t('search.recent'))
  const rest = TOOL_ENTRIES.filter((entry) => !seen.has(entry.id))
  for (const entry of rest) push(entry, hasSections ? t('search.allTools') : '')
  return list
})

/** 同一 section 只在第一行展示标题 */
const rowsWithHeaders = computed(() =>
  rows.value.map((row, index) => ({
    ...row,
    showHeader: Boolean(row.section) && rows.value[index - 1]?.section !== row.section,
  })),
)

watch(
  () => props.open,
  (open) => {
    if (open) {
      query.value = ''
      activeIndex.value = 0
      nextTick(() => inputRef.value?.focus())
    }
  },
)

watch(query, () => {
  activeIndex.value = 0
})

function move(delta: number) {
  const total = rows.value.length
  if (!total) return
  activeIndex.value = (activeIndex.value + delta + total) % total
  nextTick(() => {
    listRef.value
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex.value}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  })
}

function choose(entry?: ToolEntry) {
  const target = entry ?? rows.value[activeIndex.value]?.entry
  if (!target) return
  recent.value = [target.id, ...recent.value.filter((id) => id !== target.id)].slice(0, 8)
  writeList(RECENT_KEY, recent.value)
  emit('select', target)
  emit('close')
}

function toggleFavorite(entry: ToolEntry) {
  favorites.value = favorites.value.includes(entry.id)
    ? favorites.value.filter((id) => id !== entry.id)
    : [entry.id, ...favorites.value]
  writeList(FAVORITES_KEY, favorites.value)
  // 收藏状态变化会重排列表，聚焦保持在原条目上
  nextTick(() => {
    const index = rows.value.findIndex((row) => row.entry.id === entry.id)
    if (index >= 0) activeIndex.value = index
  })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    choose()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

function onBackdrop(event: MouseEvent) {
  if (event.target === event.currentTarget) emit('close')
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener('keydown', onGlobalKeydown)
    else window.removeEventListener('keydown', onGlobalKeydown)
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))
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
        class="fixed inset-0 z-[70] flex items-start justify-center bg-gray-950/40 px-4 pt-[12vh] backdrop-blur-sm"
        @mousedown="onBackdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          :aria-label="t('search.title')"
          class="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="flex items-center gap-2 border-b border-gray-200 px-4 dark:border-gray-800">
            <Search :size="18" class="shrink-0 text-gray-400" />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              :placeholder="t('search.placeholder')"
              class="h-12 min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
              @keydown="onKeydown"
            />
            <kbd
              class="hidden shrink-0 rounded border border-gray-300 px-1.5 py-0.5 text-[10px] text-gray-500 sm:inline dark:border-gray-700 dark:text-gray-400"
            >
              Esc
            </kbd>
            <button
              type="button"
              class="tap-target-sm relative rounded-md p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 sm:hidden dark:hover:bg-gray-800"
              :aria-label="t('search.close')"
              @click="emit('close')"
            >
              <X :size="16" />
            </button>
          </div>

          <div ref="listRef" class="scrollbar-none min-h-0 flex-1 overflow-y-auto p-2">
            <p
              v-if="!rows.length"
              class="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400"
            >
              {{ t('search.empty') }}
            </p>

            <template v-for="(row, index) in rowsWithHeaders" :key="row.entry.id">
              <p
                v-if="row.showHeader"
                class="px-2.5 pb-1 pt-3 text-xs font-medium text-gray-400 dark:text-gray-500"
              >
                {{ row.section }}
              </p>
              <div
                :data-index="index"
                role="option"
                :aria-selected="index === activeIndex"
                class="group flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
                :class="
                  index === activeIndex
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
                "
                @mouseenter="activeIndex = index"
                @click="choose(row.entry)"
              >
                <component :is="row.entry.icon" :size="17" class="shrink-0 opacity-80" />
                <span class="min-w-0 flex-1 truncate">{{ t(row.entry.labelKey) }}</span>
                <span class="hidden shrink-0 text-xs text-gray-400 sm:inline dark:text-gray-500">
                  {{ row.groupLabel }}
                </span>
                <button
                  type="button"
                  class="tap-target-sm relative shrink-0 rounded-md p-1 transition"
                  :class="
                    favorites.includes(row.entry.id)
                      ? 'text-amber-500'
                      : 'text-gray-300 opacity-0 group-hover:opacity-100 hover:text-amber-500 focus:opacity-100 dark:text-gray-600'
                  "
                  :aria-label="
                    favorites.includes(row.entry.id)
                      ? t('search.unfavorite')
                      : t('search.favorite')
                  "
                  :title="
                    favorites.includes(row.entry.id)
                      ? t('search.unfavorite')
                      : t('search.favorite')
                  "
                  :aria-pressed="favorites.includes(row.entry.id)"
                  @click.stop="toggleFavorite(row.entry)"
                >
                  <Star
                    :size="14"
                    :fill="favorites.includes(row.entry.id) ? 'currentColor' : 'none'"
                  />
                </button>
              </div>
            </template>
          </div>

          <div
            class="flex items-center justify-between border-t border-gray-200 px-4 py-2 text-xs text-gray-400 dark:border-gray-800 dark:text-gray-500"
          >
            <span class="inline-flex items-center gap-1.5">
              <Clock3 :size="12" />
              {{ t('search.hint') }}
            </span>
            <span class="hidden sm:inline">↑ ↓ · Enter</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
