<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Check, Copy, ExternalLink, LoaderCircle, ScanBarcode, Trash2 } from 'lucide-vue-next'
import MultiImageInput from '@/components/office/MultiImageInput.vue'
import { useI18n } from '@/composables/useI18n'
import { copyText, isImageFile } from '@/utils/office/common'
import { decodeBarcodeImage } from '@/utils/office/qr'
import type { ScanItemStatus } from '@/types/office'

interface BarcodeScanItem {
  id: number
  file: File
  name: string
  size: number
  url: string
  status: ScanItemStatus
  text: string
  format: string
}

const { t } = useI18n()
const items = ref<BarcodeScanItem[]>([])
const copiedId = ref<number | null>(null)
const copyErrorId = ref<number | null>(null)
let copyTimer: ReturnType<typeof setTimeout> | null = null
let nextId = 1
let queueRunning = false

const doneCount = computed(() => items.value.filter((item) => item.status === 'done').length)
const failedCount = computed(() => items.value.filter((item) => item.status === 'error').length)

function isUrl(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim())
}

async function decodeItem(id: number) {
  const item = items.value.find((entry) => entry.id === id)
  if (!item) return
  try {
    const decoded = await decodeBarcodeImage(item.file)
    const current = items.value.find((entry) => entry.id === id)
    if (!current) return
    if (!decoded) {
      current.status = 'error'
      return
    }
    current.text = decoded.text
    current.format = decoded.format
    current.status = 'done'
  } catch {
    const current = items.value.find((entry) => entry.id === id)
    if (current) current.status = 'error'
  }
}

/** 串行处理队列，避免多张大图同时解码占用过多内存 */
async function runQueue() {
  if (queueRunning) return
  queueRunning = true
  try {
    for (;;) {
      const next = items.value.find((item) => item.status === 'pending')
      if (!next) break
      await decodeItem(next.id)
    }
  } finally {
    queueRunning = false
  }
}

function addFiles(files: File[]) {
  const images = files.filter(isImageFile)
  if (!images.length) return
  for (const file of images) {
    const id = nextId
    nextId += 1
    items.value.push({
      id,
      file,
      name: file.name || `image-${id}`,
      size: file.size,
      url: URL.createObjectURL(file),
      status: 'pending',
      text: '',
      format: '',
    })
  }
  void runQueue()
}

function removeItem(id: number) {
  const index = items.value.findIndex((item) => item.id === id)
  if (index === -1) return
  const [removed] = items.value.splice(index, 1)
  URL.revokeObjectURL(removed.url)
  if (copiedId.value === id) copiedId.value = null
  if (copyErrorId.value === id) copyErrorId.value = null
}

function clearAll() {
  for (const item of items.value) URL.revokeObjectURL(item.url)
  items.value = []
  copiedId.value = null
  copyErrorId.value = null
}

async function copyItem(item: BarcodeScanItem) {
  if (item.status !== 'done' || !item.text) return
  copyErrorId.value = null
  try {
    await copyText(item.text)
    copiedId.value = item.id
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedId.value = null
    }, 2000)
  } catch {
    copyErrorId.value = item.id
  }
}

defineExpose({ addFiles })

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
  for (const item of items.value) URL.revokeObjectURL(item.url)
})
</script>

<template>
  <div class="space-y-5">
    <section class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <MultiImageInput
        :items="items"
        :prompt="t('office.scan.barcodePrompt')"
        :hint="t('office.scan.hint')"
        @add="addFiles"
        @remove="removeItem"
        @clear="clearAll"
      />
    </section>

    <section
      v-if="items.length"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2">
          <ScanBarcode :size="17" class="text-indigo-600 dark:text-indigo-400" />
          <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('office.scan.result') }}
          </h3>
        </div>
        <span
          v-if="doneCount"
          class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
        >
          {{ t('office.scan.multiple', { n: doneCount }) }}
        </span>
        <span
          v-if="failedCount"
          class="rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {{ t('office.scan.failedCount', { n: failedCount }) }}
        </span>
      </div>

      <div class="space-y-4">
        <article
          v-for="(item, index) in items"
          :key="item.id"
          class="rounded-lg border border-gray-200 p-4 dark:border-gray-800"
        >
          <div class="mb-2 flex min-w-0 flex-wrap items-center gap-2">
            <span class="text-xs font-medium text-gray-500 dark:text-gray-400">#{{ index + 1 }}</span>
            <span
              v-if="item.format"
              class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
            >
              {{ item.format }}
            </span>
            <span class="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">
              {{ item.name }}
            </span>
          </div>

          <div
            v-if="item.status === 'pending'"
            class="flex items-center gap-2 py-2 text-sm text-gray-500 dark:text-gray-400"
          >
            <LoaderCircle :size="15" class="animate-spin" />
            {{ t('office.common.processing') }}
          </div>

          <p v-else-if="item.status === 'error'" class="py-2 text-sm text-red-700 dark:text-red-400">
            {{ t('office.scan.noBarcode') }}
          </p>

          <textarea
            v-else
            :value="item.text"
            readonly
            rows="4"
            class="scrollbar-none w-full resize-y rounded-md border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-sm text-gray-800 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          ></textarea>

          <p v-if="copyErrorId === item.id" class="mt-2 text-xs text-red-700 dark:text-red-400">
            {{ t('office.common.copyFailed') }}
          </p>

          <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
            <a
              v-if="item.status === 'done' && isUrl(item.text)"
              :href="item.text"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              <ExternalLink :size="14" />
              {{ t('office.scan.openLink') }}
            </a>
            <button
              v-if="item.status === 'done'"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="copyItem(item)"
            >
              <Check v-if="copiedId === item.id" :size="14" class="text-green-700 dark:text-green-400" />
              <Copy v-else :size="14" />
              {{ copiedId === item.id ? t('office.common.copied') : t('office.common.copy') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
              @click="removeItem(item.id)"
            >
              <Trash2 :size="14" />
              {{ t('office.common.delete') }}
            </button>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
