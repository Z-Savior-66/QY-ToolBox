<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, Trash2 } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import StitchSettingsPanel from '@/components/StitchSettings.vue'
import StitchPreview from '@/components/StitchPreview.vue'
import { useI18n } from '@/composables/useI18n'
import { convertHeicToJpeg, decodeImage, stitchImages } from '@/utils/image'
import { genId, getFileExt, isSupportedImage } from '@/utils/format'
import type { StitchSettings } from '@/types'

const { t } = useI18n()

interface StitchItem {
  id: string
  file: File
  url: string
  image: HTMLImageElement
}

const SETTINGS_KEY = 'qingyan-toolbox:stitch-settings:v1'
const DEFAULTS: StitchSettings = {
  direction: 'vertical',
  gap: 0,
  background: '#ffffff',
  format: 'image/png',
  quality: 0.9,
}

function loadSettings(): StitchSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULTS }
    const saved = JSON.parse(raw) as Partial<StitchSettings>
    return {
      direction: saved.direction === 'horizontal' ? 'horizontal' : 'vertical',
      gap:
        typeof saved.gap === 'number' ? Math.min(100, Math.max(0, Math.round(saved.gap))) : 0,
      background:
        typeof saved.background === 'string' && /^#[0-9a-f]{6}$/i.test(saved.background)
          ? saved.background
          : '#ffffff',
      format: ['image/png', 'image/jpeg', 'image/webp'].includes(saved.format ?? '')
        ? saved.format!
        : DEFAULTS.format,
      quality:
        typeof saved.quality === 'number'
          ? Math.min(1, Math.max(0.01, saved.quality))
          : DEFAULTS.quality,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

const settings = reactive<StitchSettings>(loadSettings())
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

const items = ref<StitchItem[]>([])
const isExporting = ref(false)
const errorText = ref('')

const previewImages = computed(() => items.value.map((item) => item.image))

function onUpdate(patch: Partial<StitchSettings>) {
  Object.assign(settings, patch)
}

/** 添加图片到拼接列表 */
async function addFiles(files: FileList | File[]) {
  errorText.value = ''
  for (const file of Array.from(files)) {
    if (!isSupportedImage(file)) continue
    try {
      const ext = getFileExt(file.name)
      const isHeic = ext === 'heic' || ext === 'heif' || /heic|heif/i.test(file.type)
      const blob = isHeic ? await convertHeicToJpeg(file) : file
      const url = URL.createObjectURL(blob)
      const image = await decodeImage(url)
      items.value.push({ id: genId(), file, url, image: markRaw(image) })
    } catch {
      errorText.value = t('stitch.errorDecode')
    }
  }
}

/** 调整图片顺序 */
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

/** 导出拼接后的长图 */
async function exportStitch() {
  if (items.value.length < 2 || isExporting.value) return
  isExporting.value = true
  errorText.value = ''
  try {
    const { blob } = await stitchImages(
      items.value.map((item) => item.image),
      settings,
    )
    const ext =
      settings.format === 'image/jpeg'
        ? 'jpg'
        : settings.format === 'image/webp'
          ? 'webp'
          : 'png'
    saveAs(blob, `拼接图.${ext}`)
  } catch {
    errorText.value = t('stitch.errorExport')
  } finally {
    isExporting.value = false
  }
}

onBeforeUnmount(clearAll)

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <DropZone @files="addFiles" />

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <StitchSettingsPanel :settings="settings" :disabled="isExporting" @update="onUpdate" />
      <StitchPreview :images="previewImages" :settings="settings" />
    </div>

    <!-- 图片顺序与导出 -->
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('stitch.listTitle') }}
        </h2>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="!items.length || isExporting"
            class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="clearAll"
          >
            {{ t('stitch.clear') }}
          </button>
          <button
            type="button"
            :disabled="items.length < 2 || isExporting"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            @click="exportStitch"
          >
            <Download :size="14" />
            {{ isExporting ? t('stitch.exporting') : t('stitch.export') }}
          </button>
        </div>
      </div>

      <p v-if="!items.length" class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('stitch.empty') }}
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
              :aria-label="t('stitch.moveUp')"
              :title="t('stitch.moveUp')"
              @click="move(index, -1)"
            >
              <ChevronUp :size="14" />
            </button>
            <button
              type="button"
              :disabled="index === items.length - 1"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('stitch.moveDown')"
              :title="t('stitch.moveDown')"
              @click="move(index, 1)"
            >
              <ChevronDown :size="14" />
            </button>
            <button
              type="button"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('stitch.remove')"
              :title="t('stitch.remove')"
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
