<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'
import {
  Moon,
  Sun,
  Images,
  Stamp,
  Palette,
  Ratio,
  Grid3x3,
  Wand2,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUp,
  ImagePlus,
  Globe,
} from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import ImageSettings from '@/components/ImageSettings.vue'
import ColorPreview from '@/components/ColorPreview.vue'
import ColorSettings from '@/components/ColorSettings.vue'
import PresetPreview from '@/components/PresetPreview.vue'
import PresetSettings from '@/components/PresetSettings.vue'
import WatermarkPreview from '@/components/WatermarkPreview.vue'
import WatermarkSettings from '@/components/WatermarkSettings.vue'
import Toolbar from '@/components/Toolbar.vue'
import TaskList from '@/components/TaskList.vue'
import ImagePreview from '@/components/ImagePreview.vue'
import { useTaskQueue } from '@/composables/useTaskQueue'
import { useTheme } from '@/composables/useTheme'
import { useI18n } from '@/composables/useI18n'
import { blobToExt } from '@/utils/format'
import { splitIcoBySize } from '@/utils/image'
import type { ImageTask, ProcessSettings } from '@/types'

const { theme, toggleTheme } = useTheme()
const { locale, t, toggleLocale } = useI18n()

/** 侧边栏是否收起 */
const sidebarCollapsed = ref(false)
/** 展开按钮是否可见（等抽屉收起动画结束后再出现） */
const expandVisible = ref(false)
let expandTimer: ReturnType<typeof setTimeout> | null = null

function collapseSidebar() {
  sidebarCollapsed.value = true
  if (expandTimer) clearTimeout(expandTimer)
  expandTimer = setTimeout(() => {
    expandVisible.value = true
  }, 300)
}

function expandSidebar() {
  if (expandTimer) clearTimeout(expandTimer)
  expandVisible.value = false
  sidebarCollapsed.value = false
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('dragenter', onWindowDragEnter)
  window.addEventListener('dragleave', onWindowDragLeave)
  window.addEventListener('dragover', onWindowDragOver)
  window.addEventListener('drop', onWindowDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('dragenter', onWindowDragEnter)
  window.removeEventListener('dragleave', onWindowDragLeave)
  window.removeEventListener('dragover', onWindowDragOver)
  window.removeEventListener('drop', onWindowDrop)
  if (expandTimer) clearTimeout(expandTimer)
})

/** 侧边栏导航项（第一项为当前可用工具，其余为后续规划） */
const navItems = [
  { key: 'image', labelKey: 'nav.image', icon: Images, available: true },
  { key: 'watermark', labelKey: 'nav.watermark', icon: Stamp, available: true },
  { key: 'color', labelKey: 'nav.color', icon: Palette, available: true },
  { key: 'preset', labelKey: 'nav.preset', icon: Ratio, available: true },
  { key: 'grid', labelKey: 'nav.grid', icon: Grid3x3, available: false },
  { key: 'cutout', labelKey: 'nav.cutout', icon: Wand2, available: false },
]

/** 当前选中项与滑动高亮块位置 */
const selectedTool = ref('image')
/** 当前激活的工具面板 */
const activeTool = ref<'image' | 'watermark' | 'color' | 'preset'>('image')
const highlightTop = ref(0)
const highlightHeight = ref(36)

/** 点击切换选中项，高亮块滑到目标位置 */
function selectTool(key: string, event: MouseEvent) {
  const item = navItems.find((t) => t.key === key)
  if (!item?.available) return
  selectedTool.value = key
  if (key === 'image' || key === 'watermark' || key === 'color' || key === 'preset') {
    if (activeTool.value !== key) previewTask.value = null
    activeTool.value = key
  }
  const btn = event.currentTarget as HTMLElement
  highlightTop.value = btn.offsetTop
  highlightHeight.value = btn.offsetHeight
}

/** 图片处理与水印为独立模块：各自拥有独立的队列与设置 */
const imageQueue = useTaskQueue({ settingsKey: 'qingyan-toolbox:settings' })
const watermarkQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:watermark-settings:v7',
  defaults: { format: 'original', quality: 1 },
  alwaysWatermark: true,
})
const colorQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:color-settings:v1',
  defaults: { format: 'original', quality: 1 },
  applyColor: true,
})
const presetQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:preset-settings:v2',
  defaults: { format: 'original', quality: 1 },
  presetFrame: true,
})

const activeQueue = computed(() =>
  activeTool.value === 'watermark'
    ? watermarkQueue
    : activeTool.value === 'color'
      ? colorQueue
      : activeTool.value === 'preset'
        ? presetQueue
        : imageQueue,
)
const tasks = computed(() => activeQueue.value.tasks.value)
const settings = computed(() => activeQueue.value.settings)
const stats = computed(() => activeQueue.value.stats.value)
const isRunning = computed(() => activeQueue.value.isRunning.value)
const watermarkImageUrl = computed(() => activeQueue.value.watermarkImageUrl.value)
/** 水印预览底图：水印队列中的第一张图片 */
const watermarkPreviewUrl = computed(() => watermarkQueue.tasks.value[0]?.sourceUrl ?? null)
/** 调色预览底图：调色队列中的第一张图片 */
const colorPreviewUrl = computed(() => colorQueue.tasks.value[0]?.sourceUrl ?? null)
/** 常用尺寸预览底图：尺寸队列中的第一张图片 */
const presetPreviewUrl = computed(() => presetQueue.tasks.value[0]?.sourceUrl ?? null)

function removeTask(id: string) {
  activeQueue.value.removeTask(id)
}

function clearAll() {
  activeQueue.value.clearAll()
}

function cancelProcessing() {
  activeQueue.value.cancelProcessing()
}

function processAll() {
  return activeQueue.value.processAll()
}

function reprocessAll() {
  return activeQueue.value.reprocessAll()
}

function processTask(id: string) {
  return activeQueue.value.processTask(id)
}

/** 当前预览的任务（null 表示未打开预览） */
const previewTask = ref<ImageTask | null>(null)
/** 打开预览的元素（关闭后归还焦点） */
let previewOpener: HTMLElement | null = null

function openPreview(task: ImageTask) {
  previewOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  previewTask.value = task
}

function closePreview() {
  previewTask.value = null
  const opener = previewOpener
  previewOpener = null
  opener?.focus()
}
/** 是否正在生成 ZIP */
const isZipping = ref(false)
/** 是否显示返回顶部按钮（滚动超过一屏后出现） */
const showBackToTop = ref(false)

function onScroll() {
  showBackToTop.value = window.scrollY > 300
}

function backToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

const toast = ref<{ text: string; type: 'info' | 'error' } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(text: string, type: 'info' | 'error' = 'info') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 4000)
}

async function onFiles(files: FileList) {
  const skipped = await activeQueue.value.addFiles(files)
  if (skipped.length) {
    showToast(
      t('toast.skipped', {
        n: skipped.length,
        names: `${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}`,
      }),
      'error',
    )
  }
}

/** 是否正在拖拽文件到页面（显示提示遮罩） */
const isDragOver = ref(false)
let dragDepth = 0

/** 拖拽内容是否包含文件 */
function hasFiles(e: DragEvent) {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

/** 全页面拖拽导入：阻止浏览器默认打开文件的行为 */
function onWindowDragEnter(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  dragDepth++
  isDragOver.value = true
}

function onWindowDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDragOver.value = false
}

function onWindowDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function onWindowDrop(e: DragEvent) {
  dragDepth = 0
  isDragOver.value = false
  if (!hasFiles(e)) return
  e.preventDefault()
  const files = e.dataTransfer?.files
  if (files?.length) onFiles(files)
}

function onUpdateSettings(patch: Partial<ProcessSettings>) {
  Object.assign(activeQueue.value.settings, patch)
}

function onUpdateWatermark(patch: Partial<ProcessSettings['watermark']>) {
  Object.assign(activeQueue.value.settings.watermark, patch)
}

function onUpdateColor(patch: Partial<ProcessSettings['color']>) {
  Object.assign(activeQueue.value.settings.color, patch)
}

function onUpdatePreset(patch: Partial<ProcessSettings['preset']>) {
  Object.assign(activeQueue.value.settings.preset, patch)
}

async function onUploadWatermark(file: File) {
  try {
    await watermarkQueue.setWatermarkImage(file)
  } catch {
    showToast(t('watermark.noImage'), 'error')
  }
}

function clearWatermarkImage() {
  watermarkQueue.clearWatermarkImage()
}

async function onDownload(task: ImageTask) {
  if (!task.resultBlob) return
  const ext = blobToExt(task.resultBlob)

  // ICO 下载：
  // - 全尺寸开 + 勾选了具体尺寸 → ZIP（完整 ICO + 所选单尺寸 ICO）
  // - 全尺寸开且无具体尺寸 → 直接下载完整 .ico
  // - 全尺寸关 → 所选尺寸各一个独立 ICO（多个打包 ZIP）
  if (ext === 'ico') {
    const parts = await splitIcoBySize(task.resultBlob)
    const s = activeQueue.value.settings
    const needZip = s.icoFull ? s.icoSizes.length > 0 : parts.length > 1
    if (needZip) {
      isZipping.value = true
      try {
        const zip = new JSZip()
        if (s.icoFull) {
          zip.file(`${task.baseName}.ico`, task.resultBlob)
        }
        for (const part of parts) {
          if (!s.icoFull || s.icoSizes.includes(part.size)) {
            zip.file(`${task.baseName}-${part.size}.ico`, part.blob)
          }
        }
        const blob = await zip.generateAsync({ type: 'blob' })
        saveAs(blob, `${task.baseName}.zip`)
      } catch (err) {
        showToast(
          t('toast.zipError', { msg: err instanceof Error ? err.message : '未知错误' }),
          'error',
        )
      } finally {
        isZipping.value = false
      }
      return
    }
  }

  saveAs(task.resultBlob, `${task.baseName}.${ext}`)
}

async function onDownloadAll() {
  const doneTasks = tasks.value.filter((t) => t.status === 'done' && t.resultBlob)
  if (doneTasks.length === 0) return

  if (doneTasks.length === 1) {
    // 只有一张时直接下载（多尺寸 ICO 会自行打包）
    await onDownload(doneTasks[0])
    return
  }

  const zip = new JSZip()
  const usedNames = new Set<string>()

  /** 加入文件并处理重名 */
  const addFile = (name: string, blob: Blob) => {
    let finalName = name
    const dot = name.lastIndexOf('.')
    const base = dot === -1 ? name : name.slice(0, dot)
    const ext = dot === -1 ? '' : name.slice(dot)
    let i = 1
    while (usedNames.has(finalName)) {
      finalName = `${base}-${i}${ext}`
      i++
    }
    usedNames.add(finalName)
    zip.file(finalName, blob)
  }

  for (const task of doneTasks) {
    const ext = blobToExt(task.resultBlob)
    // ICO：全尺寸加入完整 .ico，所选具体尺寸各加入独立 ICO
    if (ext === 'ico') {
      const parts = await splitIcoBySize(task.resultBlob!)
      const s = activeQueue.value.settings
      if (s.icoFull) {
        addFile(`${task.baseName}.ico`, task.resultBlob!)
        for (const part of parts) {
          if (s.icoSizes.includes(part.size)) {
            addFile(`${task.baseName}-${part.size}.ico`, part.blob)
          }
        }
      } else if (parts.length > 1) {
        for (const part of parts) {
          addFile(`${task.baseName}-${part.size}.ico`, part.blob)
        }
      } else {
        addFile(`${task.baseName}.ico`, task.resultBlob!)
      }
      continue
    }
    addFile(`${task.baseName}.${ext}`, task.resultBlob!)
  }

  isZipping.value = true
  try {
    const blob = await zip.generateAsync({ type: 'blob' })
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    saveAs(blob, `qingyan-${timestamp}.zip`)
    showToast(t('toast.zipped', { n: doneTasks.length }))
  } catch (err) {
    showToast(
      t('toast.zipError', { msg: err instanceof Error ? err.message : '未知错误' }),
      'error',
    )
  } finally {
    isZipping.value = false
  }
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div
    class="flex min-h-screen flex-col bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100"
  >
    <!-- 顶部标题栏（全宽，吸顶） -->
    <header class="sticky top-0 z-30 bg-gray-50 select-none dark:bg-gray-950">
      <div class="absolute right-4 top-4 flex items-center gap-2">
        <button
          type="button"
          class="rounded-full border border-gray-200 bg-white p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :title="theme === 'dark' ? t('theme.light') : t('theme.dark')"
          :aria-label="theme === 'dark' ? t('theme.light') : t('theme.dark')"
          @click="toggleTheme"
        >
          <Sun v-if="theme === 'dark'" :size="18" />
          <Moon v-else :size="18" />
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :title="t('lang.switch')"
          :aria-label="t('lang.switch')"
          @click="toggleLocale"
        >
          <Globe :size="16" />
          <span class="w-5 text-center text-xs font-semibold">
            {{ locale === 'zh' ? 'EN' : '中' }}
          </span>
        </button>
      </div>
      <div class="mx-auto max-w-5xl px-4 py-4 text-center sm:px-6 lg:px-8">
        <h1
          class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-5xl tracking-wide text-transparent sm:text-6xl dark:from-indigo-400 dark:to-slate-300"
        >
          清砚工具箱
        </h1>
        <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
          {{ t('subtitle') }}
        </p>
      </div>
    </header>

    <div class="relative flex flex-1 pb-3">
      <!-- 展开侧边栏按钮（内容区左上角，抽屉收起后出现） -->
      <Transition
        enter-active-class="transition duration-300 ease-out"
        enter-from-class="-translate-x-1 opacity-0"
        enter-to-class="translate-x-0 opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <button
          v-if="expandVisible"
          type="button"
          class="fixed left-3 top-3 z-40 hidden rounded-full border border-gray-200 bg-white p-2 text-gray-500 shadow-sm transition hover:bg-gray-200 hover:text-gray-700 lg:inline-flex dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :title="t('nav.expand')"
          :aria-label="t('nav.expand')"
          @click="expandSidebar"
        >
          <PanelLeftOpen :size="18" />
        </button>
      </Transition>

      <!-- 左侧占位：始终保留宽度，收起/展开不影响主内容位置 -->
      <div class="ml-3 hidden w-56 shrink-0 lg:block" aria-hidden="true"></div>

      <!-- 侧边栏：固定悬浮卡片（页面顶部到底部，覆盖顶栏左侧空白区） -->
      <Transition
        enter-active-class="transition-transform duration-300 ease-out"
        enter-from-class="-translate-x-full"
        enter-to-class="translate-x-0"
        leave-active-class="transition-transform duration-200 ease-in"
        leave-from-class="translate-x-0"
        leave-to-class="-translate-x-full"
      >
        <div
          v-if="!sidebarCollapsed"
          class="fixed bottom-3 left-3 top-3 z-40 hidden w-56 flex-col rounded-2xl border border-gray-200 bg-white shadow-lg shadow-gray-200/60 select-none lg:flex dark:border-gray-800 dark:bg-gray-900 dark:shadow-black/30"
        >
          <div class="flex flex-col p-3">
            <div class="relative flex items-center justify-center">
              <p class="text-sm font-medium tracking-wider text-gray-500 dark:text-gray-400">
                {{ t('nav.title') }}
              </p>
              <button
                type="button"
                class="absolute right-0 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 transition hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
                title="收起侧边栏"
                aria-label="收起侧边栏"
                @click="collapseSidebar"
              >
                <PanelLeftClose :size="16" />
              </button>
            </div>
            <nav class="relative mt-2 space-y-1">
              <!-- 选中高亮块（切换时基础滑行） -->
              <div
                class="pointer-events-none absolute inset-x-0 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                :style="{
                  height: `${highlightHeight}px`,
                  transform: `translateY(${highlightTop}px)`,
                }"
              ></div>

              <button
                v-for="tool in navItems"
                :key="tool.key"
                type="button"
                :data-selected="tool.key === selectedTool"
                class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  tool.key === selectedTool
                    ? 'text-indigo-700 dark:text-indigo-300'
                    : 'text-gray-500 dark:text-gray-400'
                "
                :title="tool.available ? undefined : `${t(tool.labelKey)}（${t('nav.soon')}）`"
                @click="selectTool(tool.key, $event)"
              >
                <component :is="tool.icon" :size="18" />
                <span class="flex-1 truncate">{{ t(tool.labelKey) }}</span>
                <span
                  v-if="!tool.available"
                  class="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                >
                  {{ t('nav.soon') }}
                </span>
              </button>
            </nav>
          </div>
        </div>
      </Transition>

      <!-- 主区域 -->
      <div class="flex min-w-0 flex-1 flex-col">
        <main class="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 pt-6 pb-5 sm:px-6 lg:px-8">
          <!-- 上传区 -->
          <DropZone @files="onFiles" />

          <!-- 参数面板：按当前工具切换 -->
          <ImageSettings
            v-if="activeTool === 'image'"
            :settings="settings"
            :disabled="isRunning"
            @update="onUpdateSettings"
          />
          <div
            v-else-if="activeTool === 'watermark'"
            class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <WatermarkSettings
              :settings="settings"
              :watermark-image-url="watermarkImageUrl"
              :disabled="isRunning"
              @update="onUpdateWatermark"
              @upload-watermark="onUploadWatermark"
              @clear-watermark-image="clearWatermarkImage"
            />
            <WatermarkPreview
              :watermark="settings.watermark"
              :image-url="watermarkPreviewUrl"
              :watermark-image-url="watermarkImageUrl"
            />
          </div>
          <div
            v-else-if="activeTool === 'color'"
            class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <ColorSettings :settings="settings" :disabled="isRunning" @update="onUpdateColor" />
            <ColorPreview :color="settings.color" :image-url="colorPreviewUrl" />
          </div>
          <div v-else class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <PresetSettings :settings="settings" :disabled="isRunning" @update="onUpdatePreset" />
            <PresetPreview :frame="settings.preset" :image-url="presetPreviewUrl" />
          </div>

          <!-- 工具栏 + 任务列表 / 空状态（交叉淡化切换） -->
          <Transition
            mode="out-in"
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0"
            enter-to-class="opacity-100"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100"
            leave-to-class="opacity-0"
          >
            <div v-if="tasks.length" key="tasks" class="space-y-5">
              <Toolbar
                :stats="stats"
                :is-running="isRunning"
                :is-zipping="isZipping"
                @process-all="processAll"
                @reprocess-all="reprocessAll"
                @clear="clearAll"
                @download-all="onDownloadAll"
                @cancel="cancelProcessing"
              />
              <TaskList
                :tasks="tasks"
                :disabled="isRunning"
                @remove="removeTask"
                @retry="processTask"
                @download="onDownload"
                @preview="openPreview"
              />
            </div>

            <div
              v-else
              key="empty"
              class="flex flex-col items-center rounded-lg border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900"
            >
              <Images :size="40" class="mb-3 text-gray-300 dark:text-gray-600" />
              <p class="text-sm text-gray-500 dark:text-gray-400">
                {{ t('empty') }}
              </p>
            </div>
          </Transition>
        </main>

        <!-- 页脚说明（与侧边栏底部对齐） -->
        <footer class="text-center">
          <span
            class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-base text-transparent dark:from-indigo-400 dark:to-slate-300"
          >
            {{ t('footer') }}
          </span>
        </footer>
      </div>

      <!-- 右侧对称占位：让主内容在整页居中，且不受侧边栏展开/收起影响 -->
      <div class="mr-3 hidden w-56 shrink-0 lg:block" aria-hidden="true"></div>
    </div>

    <!-- 拖拽导入提示遮罩 -->
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isDragOver"
        class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-600/10"
      >
        <div
          class="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-indigo-400 bg-white/90 px-12 py-8 shadow-xl dark:border-indigo-500 dark:bg-gray-900/90"
        >
          <ImagePlus :size="40" class="text-indigo-500 dark:text-indigo-400" />
          <p class="text-sm font-medium text-indigo-600 dark:text-indigo-300">
            {{ t('drag.hint') }}
          </p>
        </div>
      </div>
    </Transition>

    <!-- 返回顶部（右下角） -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <button
        v-if="showBackToTop"
        type="button"
        class="fixed bottom-6 right-6 z-40 rounded-full border border-gray-200 bg-white p-2.5 text-gray-500 shadow-lg transition hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :title="t('backToTop')"
        :aria-label="t('backToTop')"
        @click="backToTop"
      >
        <ArrowUp :size="18" />
      </button>
    </Transition>

    <!-- Toast 提示 -->
    <Transition
      enter-active-class="transition ease-out duration-200"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition ease-in duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg"
        :class="
          toast.type === 'error'
            ? 'bg-red-600 text-white'
            : 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
        "
      >
        {{ toast.text }}
      </div>
    </Transition>

    <!-- 图片预览 -->
    <ImagePreview :task="previewTask" @close="closePreview" />
  </div>
</template>
