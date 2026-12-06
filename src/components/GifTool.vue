<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, Trash2 } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import GifSettingsPanel from '@/components/GifSettings.vue'
import GifPreview from '@/components/GifPreview.vue'
import { useI18n } from '@/composables/useI18n'
import { decodeImage, encodeGifImages } from '@/utils/image'
import { genId, getFileExt } from '@/utils/format'
import type { GifSettings } from '@/types'

const { t } = useI18n()

interface GifItem {
  id: string
  file: File
  url: string
  image: HTMLImageElement
}

const SETTINGS_KEY = 'qingyan-toolbox:gif-settings:v1'
const DEFAULTS: GifSettings = {
  delay: 500,
  width: 640,
  background: '#ffffff',
  colors: 256,
  loop: true,
}

function loadSettings(): GifSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULTS }
    const saved = JSON.parse(raw) as Partial<GifSettings>
    return {
      delay:
        typeof saved.delay === 'number'
          ? Math.min(2000, Math.max(50, Math.round(saved.delay)))
          : DEFAULTS.delay,
      width:
        typeof saved.width === 'number' && [0, 800, 640, 480, 320].includes(saved.width)
          ? saved.width
          : DEFAULTS.width,
      background:
        typeof saved.background === 'string' && /^#[0-9a-f]{6}$/i.test(saved.background)
          ? saved.background
          : DEFAULTS.background,
      colors:
        typeof saved.colors === 'number' && [64, 128, 256].includes(saved.colors)
          ? saved.colors
          : DEFAULTS.colors,
      loop: typeof saved.loop === 'boolean' ? saved.loop : DEFAULTS.loop,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

const settings = reactive<GifSettings>(loadSettings())
watch(
  settings,
  () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      // 存储不可用时忽略
    }
  },
  { deep: true },
)

const items = ref<GifItem[]>([])
const isExporting = ref(false)
const errorText = ref('')

const previewImages = computed(() => items.value.map((item) => item.image))

function isGifFile(file: File): boolean {
  return /gif/i.test(file.type) || getFileExt(file.name) === 'gif'
}

function onUpdate(patch: Partial<GifSettings>) {
  Object.assign(settings, patch)
}

/** 添加图片到 GIF 合并列表 */
async function addFiles(files: FileList | File[]) {
  errorText.value = ''
  for (const file of Array.from(files)) {
    if (!isGifFile(file)) {
      errorText.value = t('gif.unsupported')
      continue
    }
    try {
      const url = URL.createObjectURL(file)
      const image = await decodeImage(url)
      items.value.push({ id: genId(), file, url, image: markRaw(image) })
    } catch {
      errorText.value = t('gif.errorDecode')
    }
  }
}

/** 调整帧顺序 */
function move(index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= items.value.length) return
  const list = items.value
  ;[list[index], list[next]] = [list[next], list[index]]
}

function remove(index: number) {
  const item = items.value[index]
  if (!item) return
  URL.revokeObjectURL(item.url)
  items.value.splice(index, 1)
}

function clearAll() {
  for (const item of items.value) URL.revokeObjectURL(item.url)
  items.value = []
}

/** 导出合并后的动图 */
async function exportGif() {
  if (!items.value.length || isExporting.value) return
  isExporting.value = true
  errorText.value = ''
  try {
    const blob = await encodeGifImages(
      items.value.map((item) => item.image),
      settings,
    )
    saveAs(blob, '动图.gif')
  } catch {
    errorText.value = t('gif.errorExport')
  } finally {
    isExporting.value = false
  }
}

onBeforeUnmount(clearAll)

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <DropZone
      accept=".gif,image/gif"
      drag-key="gif.drag"
      hint-key="gif.uploadHint"
      @files="addFiles"
    />

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <GifSettingsPanel :settings="settings" :disabled="isExporting" @update="onUpdate" />
      <GifPreview :images="previewImages" :settings="settings" />
    </div>

    <!-- 帧顺序与导出 -->
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('gif.listTitle') }}
        </h2>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="!items.length || isExporting"
            class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="clearAll"
          >
            {{ t('gif.clear') }}
          </button>
          <button
            type="button"
            :disabled="!items.length || isExporting"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            @click="exportGif"
          >
            <Download :size="14" />
            {{ isExporting ? t('gif.exporting') : t('gif.export') }}
          </button>
        </div>
      </div>

      <p v-if="!items.length" class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('gif.empty') }}
      </p>
      <div v-else class="flex flex-wrap gap-3">
        <div v-for="(item, index) in items" :key="item.id" class="w-28">
          <div
            class="relative overflow-hidden rounded-md border border-gray-200 bg-gray-100 dark:border-gray-700 dark:bg-gray-800"
          >
            <img :src="item.url" alt="" class="h-20 w-full object-cover" />
            <span
              class="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs font-medium text-white"
            >
              {{ index + 1 }}
            </span>
          </div>
          <div class="mt-1 flex items-center justify-between">
            <button
              type="button"
              :disabled="index === 0"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('gif.moveUp')"
              :title="t('gif.moveUp')"
              @click="move(index, -1)"
            >
              <ChevronUp :size="14" />
            </button>
            <button
              type="button"
              :disabled="index === items.length - 1"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('gif.moveDown')"
              :title="t('gif.moveDown')"
              @click="move(index, 1)"
            >
              <ChevronDown :size="14" />
            </button>
            <button
              type="button"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('gif.remove')"
              :title="t('gif.remove')"
              @click="remove(index)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>
      <p v-if="errorText" class="mt-2 text-xs text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>
  </div>
</template>
