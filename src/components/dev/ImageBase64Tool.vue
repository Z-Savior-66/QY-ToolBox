<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Download, ImagePlus, Images } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes } from '@/utils/format'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

type Mode = 'encode' | 'decode'

interface EncodedImage {
  dataUri: string
  base64: string
  mime: string
  width: number
  height: number
  size: number
  name: string
}

interface DecodedImage {
  dataUri: string
  mime: string
}

const MAX_SIZE = 15 * 1024 * 1024

const mode = ref<Mode>('encode')
const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const reading = ref(false)
const encodeError = ref('')
const encoded = ref<EncodedImage | null>(null)

const decodeInput = ref('')
const decoded = ref<DecodedImage | null>(null)
const decodeError = ref(false)
let decodeTimer: number | undefined

const modeOptions = computed(() => [
  { value: 'encode' as const, label: t('dev.imageBase64.encode') },
  { value: 'decode' as const, label: t('dev.imageBase64.decode') },
])

const encodedRows = computed(() => {
  if (!encoded.value) return []
  return [
    { key: 'dataUri', label: t('dev.imageBase64.dataUri'), value: encoded.value.dataUri },
    { key: 'raw', label: t('dev.imageBase64.raw'), value: encoded.value.base64 },
    { key: 'css', label: t('dev.imageBase64.css'), value: `background-image: url("${encoded.value.dataUri}");` },
    { key: 'html', label: t('dev.imageBase64.html'), value: `<img src="${encoded.value.dataUri}" alt="${encoded.value.name}" />` },
  ]
})

const encodedInfo = computed(() => {
  if (!encoded.value) return ''
  return t('dev.imageBase64.info', {
    type: encoded.value.mime.replace('image/', '').toUpperCase(),
    width: encoded.value.width,
    height: encoded.value.height,
    size: formatBytes(encoded.value.size),
  })
})

const decodedExtension = computed(() => {
  switch (decoded.value?.mime) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/gif':
      return 'gif'
    case 'image/webp':
      return 'webp'
    case 'image/svg+xml':
      return 'svg'
    default:
      return 'png'
  }
})

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function imageSize(dataUri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'))
    image.src = dataUri
  })
}

async function loadFile(file: File) {
  reading.value = true
  encodeError.value = ''
  try {
    if (!file.type.startsWith('image/')) {
      encodeError.value = t('dev.imageBase64.notImage')
      return
    }
    if (file.size > MAX_SIZE) {
      encodeError.value = t('dev.imageBase64.tooLarge', { size: formatBytes(MAX_SIZE) })
      return
    }
    const dataUri = await readAsDataUrl(file)
    const comma = dataUri.indexOf(',')
    const meta = /^data:([^;,]+);base64$/.exec(dataUri.slice(0, comma))
    if (comma < 0 || !meta) {
      encodeError.value = t('dev.imageBase64.invalid')
      return
    }
    const { width, height } = await imageSize(dataUri)
    encoded.value = {
      dataUri,
      base64: dataUri.slice(comma + 1),
      mime: meta[1],
      width,
      height,
      size: file.size,
      name: file.name,
    }
  } catch {
    encodeError.value = t('dev.imageBase64.invalid')
  } finally {
    reading.value = false
  }
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void loadFile(file)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void loadFile(file)
}

function clearEncoded() {
  encoded.value = null
  encodeError.value = ''
}

function guessMime(base64: string): string {
  if (base64.startsWith('iVBOR')) return 'image/png'
  if (base64.startsWith('/9j/')) return 'image/jpeg'
  if (base64.startsWith('R0lGOD')) return 'image/gif'
  if (base64.startsWith('UklGR')) return 'image/webp'
  return 'image/png'
}

function parseBase64Input(value: string): DecodedImage | null {
  const text = value.trim()
  if (!text) return null
  let mime = ''
  let data = text
  const uri = /^data:([\w.+-]+\/[\w.+-]+);base64,([\s\S]*)$/.exec(text)
  if (uri) {
    mime = uri[1]
    data = uri[2]
  }
  const clean = data.replace(/\s+/g, '')
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean) || clean.length % 4 !== 0) return null
  try {
    atob(clean)
  } catch {
    return null
  }
  const resolved = mime || guessMime(clean)
  return { dataUri: `data:${resolved};base64,${clean}`, mime: resolved }
}

function updateDecoded() {
  decoded.value = parseBase64Input(decodeInput.value)
  decodeError.value = !decoded.value && decodeInput.value.trim().length > 0
}

watch(decodeInput, () => {
  if (decodeTimer) window.clearTimeout(decodeTimer)
  decodeTimer = window.setTimeout(updateDecoded, 180)
})

function downloadDecoded() {
  if (!decoded.value) return
  const link = document.createElement('a')
  link.href = decoded.value.dataUri
  link.download = `image.${decodedExtension.value}`
  link.click()
}

function onPaste(event: ClipboardEvent) {
  if (mode.value !== 'encode') return
  const target = event.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'))
    return
  const item = Array.from(event.clipboardData?.items ?? []).find((entry) =>
    entry.type.startsWith('image/'),
  )
  const file = item?.getAsFile()
  if (file) {
    event.preventDefault()
    void loadFile(file)
  }
}

async function addFiles(files: File[]) {
  const file = files[0]
  if (file) {
    mode.value = 'encode'
    await loadFile(file)
  }
}

defineExpose({ addFiles })

onMounted(() => window.addEventListener('paste', onPaste))
onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
  if (decodeTimer) window.clearTimeout(decodeTimer)
})
</script>

<template>
  <div class="space-y-5">
    <div class="max-w-md">
      <SegmentedControl v-model="mode" :options="modeOptions" />
    </div>

    <template v-if="mode === 'encode'">
      <div
        v-if="!encoded"
        role="button"
        tabindex="0"
        :aria-label="t('dev.imageBase64.choose')"
        class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
        :class="
          dragging
            ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-gray-600'
        "
        @click="fileInput?.click()"
        @keydown.enter.prevent="fileInput?.click()"
        @keydown.space.prevent="fileInput?.click()"
        @dragenter.prevent="dragging = true"
        @dragover.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent.stop="onDrop"
      >
        <ImagePlus :size="36" class="text-gray-500 dark:text-gray-400" />
        <p class="mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.imageBase64.drop') }}
          <span class="text-indigo-600 dark:text-indigo-400">
            {{ t('dev.imageBase64.choose') }}
          </span>
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ t('dev.imageBase64.paste') }}</p>
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          class="hidden"
          @click.stop
          @change="onFileChange"
        />
      </div>

      <p v-if="reading" class="text-sm text-gray-500 dark:text-gray-400">…</p>
      <p v-if="encodeError" class="text-sm text-red-700 dark:text-red-400">
        {{ encodeError }}
      </p>

      <section
        v-if="encoded"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-start gap-4">
          <img
            :src="encoded.dataUri"
            :alt="encoded.name"
            class="h-24 w-24 shrink-0 rounded-md border border-gray-200 bg-gray-50 object-contain dark:border-gray-700 dark:bg-gray-800"
          />
          <div class="flex min-w-0 flex-1 items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                {{ encoded.name }}
              </p>
              <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ encodedInfo }}</p>
            </div>
            <button type="button" class="clear-btn shrink-0" @click="clearEncoded">
              {{ t('dev.imageBase64.clear') }}
            </button>
          </div>
        </div>
      </section>

      <section
        v-if="encoded"
        class="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
      >
        <div
          v-for="row in encodedRows"
          :key="row.key"
          class="border-b border-gray-100 px-4 py-2.5 last:border-b-0 dark:border-gray-800"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ row.label }}</span>
            <CopyButton :value="row.value" />
          </div>
          <p class="mt-1 truncate font-mono text-xs text-gray-700 dark:text-gray-300">
            {{ row.value }}
          </p>
        </div>
      </section>

    </template>

    <template v-else>
      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.imageBase64.decodeInput') }}
          </span>
          <textarea
            v-model="decodeInput"
            rows="6"
            spellcheck="false"
            :placeholder="t('dev.imageBase64.decodePlaceholder')"
            class="scrollbar-none block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed break-all text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </label>
        <p v-if="decodeError" class="mt-3 text-sm text-red-700 dark:text-red-400">
          {{ t('dev.imageBase64.invalid') }}
        </p>
      </section>

      <section
        v-if="decoded"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Images :size="17" />
            {{ t('dev.imageBase64.preview') }}
          </h3>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
            @click="downloadDecoded"
          >
            <Download :size="15" />
            {{ t('dev.imageBase64.download') }}
          </button>
        </div>
        <p class="mt-2 font-mono text-xs text-gray-500 dark:text-gray-400">{{ decoded.mime }}</p>
        <div class="mt-4 flex justify-center rounded-md bg-gray-50 p-4 dark:bg-gray-800/50">
          <img
            :src="decoded.dataUri"
            :alt="t('dev.imageBase64.preview')"
            class="max-h-[320px] max-w-full object-contain"
          />
        </div>
      </section>
    </template>
  </div>
</template>
