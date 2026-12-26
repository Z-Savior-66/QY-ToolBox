<script setup lang="ts">
import { computed, ref } from 'vue'
import { Download, FileCode, FileText, Upload } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useHandoffTarget } from '@/composables/useToolHandoff'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { downloadBlob, getBaseName, readFileBuffer, readFileText, selectAllOnFocus } from '@/utils/office/common'
import { formatBytes } from '@/utils/format'
import { base64ToBytes, bytesToBase64, decodeUtf8, encodeUtf8 } from '@/utils/security/encoding'

const props = defineProps<{ feature: string }>()

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type SourceMode = 'text' | 'file'

const decodeMode = computed(() => props.feature === 'base64Decode')

const mode = ref<SourceMode>('text')
const text = ref('')
const file = ref<File | null>(null)
const fileBytes = ref<Uint8Array | null>(null)
const decodeInput = ref('')
const decodeFile = ref<File | null>(null)
const urlSafe = ref(false)
const noPadding = ref(false)
const readError = ref('')
const fileRef = ref<HTMLInputElement | null>(null)

let fileToken = 0
let decodeFileToken = 0

const modeOptions = computed(() => [
  { value: 'text' as const, label: t('security.base64.text') },
  { value: 'file' as const, label: t('security.base64.file') },
])

const sourceBytes = computed(() => {
  if (decodeMode.value) return null
  if (mode.value === 'file') return fileBytes.value
  return text.value ? encodeUtf8(text.value) : null
})

const encoded = computed(() => {
  if (decodeMode.value || !sourceBytes.value) return ''
  return bytesToBase64(sourceBytes.value, { urlSafe: urlSafe.value, pad: !noPadding.value })
})

const decodedBytes = computed(() => {
  if (!decodeMode.value || !decodeInput.value.trim()) return null
  return base64ToBytes(decodeInput.value)
})

const decodedText = computed(() => {
  if (!decodedBytes.value) return null
  return decodeUtf8(decodedBytes.value)
})

const errorText = computed(() => {
  if (!decodeMode.value || !decodeInput.value.trim()) return ''
  if (!decodedBytes.value) return t('security.base64.invalid')
  if (decodedText.value === null) return t('security.base64.invalidUtf8')
  return ''
})

const resultText = computed(() => {
  if (decodeMode.value) return decodedText.value ?? ''
  return encoded.value
})

const hasSource = computed(() =>
  decodeMode.value
    ? decodeInput.value.length > 0
    : mode.value === 'file'
      ? file.value !== null
      : text.value.length > 0,
)

const metaText = computed(() => {
  if (decodeMode.value) {
    if (!decodedBytes.value) return ''
    const bytes = decodedBytes.value.length
    if (decodedText.value === null) return t('security.common.bytes', { n: bytes })
    return `${t('security.common.bytes', { n: bytes })} · ${t('security.common.chars', {
      n: [...decodedText.value].length,
    })}`
  }
  if (!encoded.value || !sourceBytes.value) return ''
  return `${t('security.common.chars', { n: encoded.value.length })} · ${t(
    'security.common.bytes',
    { n: sourceBytes.value.length },
  )}`
})

async function setFile(picked: File) {
  const token = ++fileToken
  try {
    const buffer = await readFileBuffer(picked)
    if (token !== fileToken) return
    file.value = picked
    fileBytes.value = new Uint8Array(buffer)
    mode.value = 'file'
    readError.value = ''
  } catch {
    if (token === fileToken) readError.value = t('security.common.readError')
  }
}

async function loadDecodeFile(picked: File) {
  const token = ++decodeFileToken
  try {
    const content = await readFileText(picked)
    if (token !== decodeFileToken) return
    decodeInput.value = content
    decodeFile.value = picked
    readError.value = ''
  } catch {
    if (token === decodeFileToken) readError.value = t('security.common.readError')
  }
}

function removeFile() {
  fileToken += 1
  file.value = null
  fileBytes.value = null
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) {
    if (decodeMode.value) void loadDecodeFile(picked)
    else void setFile(picked)
  }
  input.value = ''
}

function clearInput() {
  readError.value = ''
  if (decodeMode.value) {
    decodeFileToken += 1
    decodeInput.value = ''
    decodeFile.value = null
  } else {
    fileToken += 1
    text.value = ''
    file.value = null
    fileBytes.value = null
  }
}

function downloadEncoded() {
  if (!encoded.value) return
  const base = mode.value === 'file' && file.value ? getBaseName(file.value.name) : 'text'
  downloadBlob(
    new Blob([encoded.value], { type: 'text/plain;charset=utf-8' }),
    `${base}.base64.txt`,
  )
}

function downloadDecoded() {
  const bytes = decodedBytes.value
  if (!bytes) return
  const base = decodeFile.value ? getBaseName(decodeFile.value.name) : 'decoded'
  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), `${base}-decoded.bin`)
}

async function addFiles(files: File[]) {
  const picked = files[0]
  if (!picked) return
  if (decodeMode.value) await loadDecodeFile(picked)
  else await setFile(picked)
}

defineExpose({ addFiles })

useHandoffTarget(
  () => `security/${props.feature}`,
  (payload) => {
    const content = payload.text ?? ''
    if (!content) return
    readError.value = ''
    if (decodeMode.value) {
      decodeFileToken += 1
      decodeFile.value = null
      decodeInput.value = content
    } else {
      fileToken += 1
      file.value = null
      fileBytes.value = null
      mode.value = 'text'
      text.value = content
    }
  },
)
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <FileCode :size="17" />
          {{ t('security.common.input') }}
        </h3>
        <button
          v-if="hasSource"
          type="button"
          class="clear-btn"
          @click="clearInput"
        >
          {{ t('security.common.clear') }}
        </button>
      </div>

      <template v-if="!decodeMode">
        <SegmentedControl v-model="mode" :options="modeOptions" class="mt-3" />

        <template v-if="mode === 'text'">
          <textarea
            v-model="text"
            spellcheck="false"
            :placeholder="t('security.base64.textPlaceholder')"
            class="scrollbar-none mt-3 min-h-[200px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </template>

        <template v-else>
          <button
            v-if="!file"
            type="button"
            class="mt-3 flex min-h-[200px] w-full flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-300 text-gray-500 transition hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-600 dark:border-gray-700 dark:text-gray-400 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20 dark:hover:text-indigo-300"
            @click="fileRef?.click()"
          >
            <Upload :size="28" />
            <span class="text-sm">{{ t('security.base64.fileEmpty') }}</span>
            <span class="text-xs">{{ t('security.common.importFile') }}</span>
          </button>
          <div
            v-else
            class="mt-3 flex min-h-[200px] flex-1 flex-col items-center justify-center gap-3 rounded-md border border-gray-200 bg-gray-50 px-4 py-6 text-center dark:border-gray-800 dark:bg-gray-800/40"
          >
            <FileText :size="30" class="text-indigo-600 dark:text-indigo-300" />
            <div class="min-w-0">
              <p class="text-sm font-medium break-all text-gray-900 dark:text-gray-100">
                {{ file.name }}
              </p>
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ formatBytes(file.size) }}
              </p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                @click="fileRef?.click()"
              >
                <Upload :size="13" />
                {{ t('security.common.importFile') }}
              </button>
              <button
                type="button"
                class="rounded-md px-2 py-1.5 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                @click="removeFile"
              >
                {{ t('security.common.removeFile') }}
              </button>
            </div>
          </div>
        </template>

        <div class="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <ToggleSwitch v-model="urlSafe" />
            {{ t('security.base64.urlSafe') }}
          </label>
          <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <ToggleSwitch v-model="noPadding" />
            {{ t('security.base64.noPadding') }}
          </label>
        </div>
      </template>

      <template v-else>
        <textarea
          v-model="decodeInput"
          spellcheck="false"
          :placeholder="t('security.base64.dataPlaceholder')"
          class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <div class="mt-3">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="fileRef?.click()"
          >
            <Upload :size="13" />
            {{ t('security.common.importFile') }}
          </button>
        </div>
      </template>

      <input
        ref="fileRef"
        type="file"
        :accept="decodeMode ? '.txt,.b64,.base64,text/plain' : undefined"
        class="hidden"
        @change="onPick"
      />

      <p v-if="readError" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ readError }}</p>
      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('security.base64.hint') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <FileCode :size="17" />
          {{ decodeMode ? t('security.base64.decoded') : t('security.base64.encoded') }}
        </h3>
        <CopyButton
          :active="copiedKey === 'result'"
          :disabled="!resultText"
          @copy="copy('result', resultText)"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div
        v-else-if="resultText"
        class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
          :class="decodeMode ? 'font-sans' : 'font-mono'"
          >{{ resultText }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <FileCode :size="30" />
        <p class="text-sm">{{ t('security.common.empty') }}</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p v-if="metaText" class="text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
        <span v-else></span>
        <button
          v-if="decodeMode ? !!decodedBytes : !!encoded"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="decodeMode ? downloadDecoded() : downloadEncoded()"
        >
          <Download :size="14" />
          {{ decodeMode ? t('security.base64.download') : t('security.common.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
