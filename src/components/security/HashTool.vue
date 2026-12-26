<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertTriangle, FileText, Hash, Loader2, Upload } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { readFileBuffer, selectAllOnFocus } from '@/utils/office/common'
import { formatBytes } from '@/utils/format'
import { encodeUtf8 } from '@/utils/security/encoding'
import {
  formatDigest,
  md2,
  md5,
  shaDigest,
  type DigestEncoding,
  type ShaAlgorithm,
} from '@/utils/security/hash'

const props = defineProps<{ feature: string }>()

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type InputMode = 'text' | 'file'

const mode = ref<InputMode>('text')
const text = ref('')
const file = ref<File | null>(null)
const fileBytes = ref<Uint8Array | null>(null)
const encoding = ref<DigestEncoding>('hex')
const uppercase = ref(false)
const digest = ref('')
const calculating = ref(false)
const readError = ref('')
const fileRef = ref<HTMLInputElement | null>(null)

let timer: ReturnType<typeof setTimeout> | null = null
let computeToken = 0
let fileToken = 0

const BIT_LENGTHS: Record<string, number> = {
  md5: 128,
  sha1: 160,
  sha256: 256,
  sha512: 512,
  sha3: 256,
  blake3: 256,
  md2: 128,
}

/** Web Crypto 的算法名称与工具 key 的映射 */
const SHA_ALGORITHMS: Record<string, ShaAlgorithm> = {
  sha1: 'SHA-1',
  sha256: 'SHA-256',
  sha512: 'SHA-512',
}

const modeOptions = computed(() => [
  { value: 'text' as const, label: t('security.hash.text') },
  { value: 'file' as const, label: t('security.hash.file') },
])

const encodingOptions = computed(() => [
  { value: 'hex' as const, label: t('security.hash.hex') },
  { value: 'base64' as const, label: t('security.hash.base64') },
])

const bitLength = computed(() => BIT_LENGTHS[props.feature] ?? 0)
const isLegacy = computed(() => props.feature === 'md5' || props.feature === 'md2')
const isSha1 = computed(() => props.feature === 'sha1')

const sourceBytes = computed(() => {
  if (mode.value === 'file') return fileBytes.value?.length ?? 0
  return encodeUtf8(text.value).length
})

const hasSource = computed(() =>
  mode.value === 'file' ? file.value !== null : text.value.length > 0,
)

const metaText = computed(() => {
  if (!digest.value) return ''
  return `${t('security.hash.length', { n: bitLength.value })} · ${t('security.common.bytes', {
    n: sourceBytes.value,
  })}`
})

function currentBytes(): Uint8Array | null {
  if (mode.value === 'file') return fileBytes.value
  return text.value ? encodeUtf8(text.value) : null
}

async function runDigest() {
  const token = ++computeToken
  const bytes = currentBytes()
  if (!bytes) {
    digest.value = ''
    calculating.value = false
    return
  }
  calculating.value = true
  // 让计算状态先渲染，避免大文件摘要阻塞首帧
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  if (token !== computeToken) return
  try {
    let result: Uint8Array
    if (props.feature === 'md5') result = md5(bytes)
    else if (props.feature === 'md2') result = md2(bytes)
    else if (props.feature === 'sha3') result = (await import('@noble/hashes/sha3.js')).sha3_256(bytes)
    else if (props.feature === 'blake3') {
      result = (await import('@noble/hashes/blake3.js')).blake3(bytes)
    } else result = await shaDigest(SHA_ALGORITHMS[props.feature], bytes)
    if (token !== computeToken) return
    digest.value = formatDigest(result, encoding.value, uppercase.value)
  } catch {
    if (token === computeToken) digest.value = ''
  } finally {
    if (token === computeToken) calculating.value = false
  }
}

function scheduleDigest() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void runDigest(), 120)
}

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

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (picked) void setFile(picked)
  input.value = ''
}

function removeFile() {
  fileToken += 1
  file.value = null
  fileBytes.value = null
}

function clearInput() {
  if (mode.value === 'text') text.value = ''
  else removeFile()
  readError.value = ''
}

async function addFiles(files: File[]) {
  const picked = files[0]
  if (picked) await setFile(picked)
}

watch([() => props.feature, mode, text, fileBytes, encoding, uppercase], scheduleDigest, {
  immediate: true,
})

onBeforeUnmount(() => {
  computeToken += 1
  if (timer) clearTimeout(timer)
})

defineExpose({ addFiles })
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
          <Hash :size="17" />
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

      <SegmentedControl v-model="mode" :options="modeOptions" class="mt-3" />

      <template v-if="mode === 'text'">
        <textarea
          v-model="text"
          spellcheck="false"
          :placeholder="t('security.hash.placeholder')"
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
          <span class="text-sm">{{ t('security.hash.fileEmpty') }}</span>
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

      <input ref="fileRef" type="file" class="hidden" @change="onPick" />

      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('security.hash.encoding') }}
          </span>
          <SelectField v-model="encoding" :options="encodingOptions" />
        </label>
        <label
          v-if="encoding === 'hex'"
          class="flex items-end gap-2 pb-2 text-sm text-gray-600 dark:text-gray-300"
        >
          <ToggleSwitch v-model="uppercase" />
          {{ t('security.hash.uppercase') }}
        </label>
      </div>

      <p v-if="readError" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ readError }}</p>
      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('security.hash.hint') }}</p>
      <p
        v-if="isLegacy"
        class="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400"
      >
        <AlertTriangle :size="14" class="mt-0.5 shrink-0" />
        {{ t('security.hash.legacyWarning') }}
      </p>
      <p
        v-else-if="isSha1"
        class="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400"
      >
        <AlertTriangle :size="14" class="mt-0.5 shrink-0" />
        {{ t('security.hash.sha1Warning') }}
      </p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Hash :size="17" />
          {{ t('security.hash.digest') }}
          <Loader2
            v-if="calculating"
            :size="14"
            class="animate-spin text-indigo-600 dark:text-indigo-300"
          />
        </h3>
        <CopyButton
          :active="copiedKey === 'digest'"
          :disabled="!digest"
          @copy="copy('digest', digest)"
        />
      </div>

      <div
        v-if="digest"
        class="scrollbar-none mt-3 min-h-[200px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="font-mono text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
          >{{ digest }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Hash :size="30" />
        <p class="text-sm">
          {{ calculating ? t('security.common.calculating') : t('security.common.empty') }}
        </p>
      </div>

      <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
    </section>
  </div>
</template>
