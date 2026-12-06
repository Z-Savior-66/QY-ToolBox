<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, FileImage, LoaderCircle, Play, Trash2 } from 'lucide-vue-next'
import ColorPickerField from '@/components/ColorPickerField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName } from '@/utils/format'
import { parseSvgFile, rasterizeSvg, type SvgInfo } from '@/utils/svg'

const { t } = useI18n()

const rootRef = ref<HTMLElement | null>(null)
const fileRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const file = ref<File | null>(null)
const svgUrl = ref<string | null>(null)
const svgText = ref('')
const info = ref<SvgInfo | null>(null)
const width = ref(0)
const height = ref(0)
const lockAspect = ref(true)
const transparent = ref(true)
const background = ref('#ffffff')
const isProcessing = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

function isSvg(input: File): boolean {
  return /svg/i.test(input.type) || input.name.toLowerCase().endsWith('.svg')
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearFile() {
  if (svgUrl.value) URL.revokeObjectURL(svgUrl.value)
  svgUrl.value = null
  file.value = null
  info.value = null
  svgText.value = ''
  width.value = 0
  height.value = 0
  clearResult()
  errorText.value = ''
}

async function load(input: File) {
  if (!isSvg(input)) {
    errorText.value = t('svg.unsupported')
    return
  }
  errorText.value = ''
  clearResult()
  try {
    const parsed = await parseSvgFile(input)
    if (svgUrl.value) URL.revokeObjectURL(svgUrl.value)
    file.value = input
    svgText.value = parsed.text
    info.value = parsed.info
    width.value = Math.max(1, Math.round(parsed.info.width))
    height.value = Math.max(1, Math.round(parsed.info.height))
    svgUrl.value = URL.createObjectURL(input)
  } catch {
    errorText.value = t('svg.error')
  }
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void load(picked)
  input.value = ''
}

function onPaste(e: ClipboardEvent) {
  const root = rootRef.value
  const visible = root ? (root.checkVisibility?.() ?? root.offsetParent !== null) : false
  if (!visible || !e.clipboardData) return

  const file = Array.from(e.clipboardData.files ?? []).find(isSvg)
  if (file) {
    e.preventDefault()
    void load(file)
    return
  }

  const plain = e.clipboardData.getData('text/plain')
  const html = e.clipboardData.getData('text/html')
  const match = plain.match(/<svg[\s\S]*?<\/svg>/i) ?? html.match(/<svg[\s\S]*?<\/svg>/i)
  if (match) {
    e.preventDefault()
    const pasted = new File([match[0]], '粘贴的SVG.svg', { type: 'image/svg+xml' })
    void load(pasted)
  }
}

function onDrop(e: DragEvent) {
  dragging.value = false
  const picked = e.dataTransfer?.files?.[0]
  if (picked) void load(picked)
}

async function addFiles(files: FileList | File[]) {
  const picked = Array.from(files)[0]
  if (picked) await load(picked)
}

defineExpose({ addFiles })

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function onWidthInput(e: Event) {
  const value = Math.round(Number((e.target as HTMLInputElement).value))
  if (!Number.isFinite(value)) return
  width.value = Math.max(1, Math.min(8192, value))
  if (lockAspect.value && info.value) {
    height.value = Math.max(
      1,
      Math.round((width.value * info.value.height) / info.value.width),
    )
  }
}

function onHeightInput(e: Event) {
  const value = Math.round(Number((e.target as HTMLInputElement).value))
  if (!Number.isFinite(value)) return
  height.value = Math.max(1, Math.min(8192, value))
  if (lockAspect.value && info.value) {
    width.value = Math.max(
      1,
      Math.round((height.value * info.value.width) / info.value.height),
    )
  }
}

function syncWidth(e: Event) {
  ;(e.target as HTMLInputElement).value = String(width.value)
}

function syncHeight(e: Event) {
  ;(e.target as HTMLInputElement).value = String(height.value)
}

function resetSize() {
  if (!info.value) return
  width.value = Math.max(1, Math.round(info.value.width))
  height.value = Math.max(1, Math.round(info.value.height))
}

async function process() {
  if (!file.value || !svgText.value || isProcessing.value) return
  isProcessing.value = true
  errorText.value = ''
  clearResult()
  try {
    const blob = await rasterizeSvg(svgText.value, {
      width: width.value,
      height: height.value,
      background: transparent.value ? null : background.value,
    })
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(file.value.name)}.png`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('svg.error')
  } finally {
    isProcessing.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onMounted(() => window.addEventListener('paste', onPaste))

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
  if (svgUrl.value) URL.revokeObjectURL(svgUrl.value)
  clearResult()
})
</script>

<template>
  <div ref="rootRef" class="space-y-5">
    <div
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition"
      :class="
        dragging
          ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
          : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
      "
      @click="fileRef?.click()"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <FileImage :size="36" class="text-gray-500 dark:text-gray-400" />
      <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('svg.upload') }}
      </p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('svg.uploadHint') }}</p>
      <input
        ref="fileRef"
        type="file"
        accept=".svg,image/svg+xml"
        class="hidden"
        @change="onPick"
      />
    </div>

    <section
      v-if="file && info"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex flex-wrap items-baseline gap-2">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('svg.title') }}
          </h2>
          <p class="max-w-md truncate text-xs text-gray-500 dark:text-gray-400">
            {{ file.name }} · {{ Math.round(info.width) }}×{{ Math.round(info.height) }} ·
            {{ formatBytes(file.size) }}
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700"
          @click="clearFile"
        >
          {{ t('svg.clearFile') }}
        </button>
      </div>

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div
          class="checkerboard flex min-h-[240px] items-center justify-center overflow-hidden rounded-md border border-gray-200 p-4 dark:border-gray-800"
        >
          <img :src="svgUrl ?? ''" alt="" class="max-h-[360px] max-w-full object-contain" />
        </div>

        <div class="space-y-4">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('svg.size') }}
            </label>
            <div class="grid grid-cols-2 gap-3">
              <label class="block">
                <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
                  {{ t('svg.width') }}
                </span>
                <input
                  :value="width"
                  type="number"
                  min="1"
                  max="8192"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onWidthInput"
                  @change="syncWidth"
                />
              </label>
              <label class="block">
                <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
                  {{ t('svg.height') }}
                </span>
                <input
                  :value="height"
                  type="number"
                  min="1"
                  max="8192"
                  :disabled="isProcessing"
                  class="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  @focus="onNumberFocus"
                  @input="onHeightInput"
                  @change="syncHeight"
                />
              </label>
            </div>
            <div class="mt-2 flex items-center justify-between gap-2">
              <span class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <ToggleSwitch
                  :model-value="lockAspect"
                  :disabled="isProcessing"
                  @update:model-value="lockAspect = $event"
                />
                {{ t('svg.lockAspect') }}
              </span>
              <button
                type="button"
                class="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                @click="resetSize"
              >
                {{ t('svg.resetSize') }}
              </button>
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('svg.background') }}
            </label>
            <div class="flex items-center gap-3">
              <ToggleSwitch
                :model-value="transparent"
                :disabled="isProcessing"
                @update:model-value="transparent = $event"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('svg.transparent') }}
              </span>
            </div>
            <div v-if="!transparent" class="mt-3">
              <ColorPickerField
                :model-value="background"
                :disabled="isProcessing"
                @update:model-value="background = $event"
              />
            </div>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              :disabled="isProcessing"
              class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              @click="process"
            >
              <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
              <Play v-else :size="14" />
              {{ isProcessing ? t('svg.processing') : t('svg.process') }}
            </button>
          </div>
        </div>
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h2 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('svg.result') }}
      </h2>
      <div
        class="checkerboard flex min-h-[200px] items-center justify-center overflow-hidden rounded-md border border-gray-200 p-4 dark:border-gray-800"
      >
        <img :src="resultUrl" alt="" class="max-h-[360px] max-w-full object-contain" />
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-red-50 hover:text-red-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            @click="clearResult"
          >
            <Trash2 :size="14" />
            {{ t('svg.clearResult') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="download"
          >
            <Download :size="14" />
            {{ t('svg.download') }}
          </button>
        </div>
      </div>
    </section>

    <p v-if="errorText && !file" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
  </div>
</template>

<style scoped>
.checkerboard {
  background-color: #ffffff;
  background-image:
    linear-gradient(45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(-45deg, #e5e7eb 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e5e7eb 75%),
    linear-gradient(-45deg, transparent 75%, #e5e7eb 75%);
  background-size: 16px 16px;
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
}

:global(.dark) .checkerboard {
  background-color: #111827;
  background-image:
    linear-gradient(45deg, #374151 25%, transparent 25%),
    linear-gradient(-45deg, #374151 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #374151 75%),
    linear-gradient(-45deg, transparent 75%, #374151 75%);
}
</style>
