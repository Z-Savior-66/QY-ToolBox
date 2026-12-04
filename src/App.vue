<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'
import { Moon, Sun, Images } from 'lucide-vue-next'
import DropZone from '@/components/DropZone.vue'
import ImageSettings from '@/components/ImageSettings.vue'
import Toolbar from '@/components/Toolbar.vue'
import TaskList from '@/components/TaskList.vue'
import ImagePreview from '@/components/ImagePreview.vue'
import { useTaskQueue } from '@/composables/useTaskQueue'
import { useTheme } from '@/composables/useTheme'
import { formatToExt } from '@/utils/format'
import type { ImageTask, ProcessSettings } from '@/types'

const { theme, toggleTheme } = useTheme()

const {
  tasks,
  settings,
  stats,
  isRunning,
  addFiles,
  removeTask,
  clearAll,
  cancelProcessing,
  processAll,
  reprocessAll,
  processTask,
} = useTaskQueue()

/** 当前预览的任务（null 表示未打开预览） */
const previewTask = ref<ImageTask | null>(null)
/** 是否正在生成 ZIP */
const isZipping = ref(false)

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
  const skipped = await addFiles(files)
  if (skipped.length) {
    showToast(`已跳过 ${skipped.length} 个不支持的文件：${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}`, 'error')
  }
}

function onUpdateSettings(patch: Partial<ProcessSettings>) {
  Object.assign(settings, patch)
}

async function onDownload(task: ImageTask) {
  if (!task.resultBlob) return
  const ext = formatToExt(settings.format)
  saveAs(task.resultBlob, `${task.baseName}.${ext}`)
}

async function onDownloadAll() {
  const doneTasks = tasks.value.filter((t) => t.status === 'done' && t.resultBlob)
  if (doneTasks.length === 0) return

  if (doneTasks.length === 1) {
    // 只有一张时直接下载，不打 ZIP
    await onDownload(doneTasks[0])
    return
  }

  const zip = new JSZip()
  const ext = formatToExt(settings.format)
  const usedNames = new Set<string>()

  for (const task of doneTasks) {
    let name = `${task.baseName}.${ext}`
    // 重名处理：追加序号
    let i = 1
    while (usedNames.has(name)) {
      name = `${task.baseName}-${i}.${ext}`
      i++
    }
    usedNames.add(name)
    zip.file(name, task.resultBlob!)
  }

  isZipping.value = true
  try {
    const blob = await zip.generateAsync({ type: 'blob' })
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    saveAs(blob, `qingyan-${timestamp}.zip`)
    showToast(`已打包 ${doneTasks.length} 张图片`)
  } catch (err) {
    showToast(`打包失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
  } finally {
    isZipping.value = false
  }
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
    <!-- 顶部标题栏 -->
    <header class="relative border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <button
        type="button"
        class="absolute right-4 top-4 rounded-full border border-gray-200 bg-white p-2 text-gray-500 transition hover:bg-gray-50 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :title="theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
        :aria-label="theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
        @click="toggleTheme"
      >
        <Sun v-if="theme === 'dark'" :size="18" />
        <Moon v-else :size="18" />
      </button>
      <div class="mx-auto max-w-5xl px-4 py-4 text-center sm:px-6 lg:px-8">
        <h1
          class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-5xl tracking-wide text-transparent sm:text-6xl dark:from-indigo-400 dark:to-slate-300"
        >
          清砚工具箱
        </h1>
        <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
          本地离线 · 隐私安全 — 所有图片处理均在浏览器完成，不上传服务器
        </p>
      </div>
    </header>

    <main class="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <!-- 上传区 -->
      <DropZone @files="onFiles" />

      <!-- 参数面板 -->
      <ImageSettings
        :settings="settings"
        :disabled="isRunning"
        @update="onUpdateSettings"
      />

      <!-- 工具栏 + 任务列表 -->
      <template v-if="tasks.length">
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
          :settings="settings"
          :disabled="isRunning"
          @remove="removeTask"
          @retry="processTask"
          @download="onDownload"
          @preview="previewTask = $event"
        />
      </template>

      <!-- 空状态 -->
      <div
        v-else
        class="flex flex-col items-center rounded-lg border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900"
      >
        <Images :size="40" class="mb-3 text-gray-300 dark:text-gray-600" />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          把图片拖到上方区域，或点击选择文件开始。
        </p>
        <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">
          图片全程在本地处理，不会上传服务器
        </p>
      </div>

      <!-- 页脚说明 -->
      <footer class="pt-4 text-center">
        <span
          class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-base text-transparent dark:from-indigo-400 dark:to-slate-300"
        >
          清砚工具箱 · 本地处理 · 不上传 · 无水印
        </span>
      </footer>
    </main>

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
    <ImagePreview
      v-if="previewTask"
      :task="previewTask"
      @close="previewTask = null"
    />
  </div>
</template>
