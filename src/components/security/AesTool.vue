<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Unlock } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { decryptText, encryptText } from '@/utils/security/aes'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type AesMode = 'encrypt' | 'decrypt'
type AesDisplayError =
  'emptyInput' | 'emptyPassword' | 'invalidFormat' | 'decryptFailed' | 'invalidUtf8'

const mode = ref<AesMode>('encrypt')
const plaintext = ref('')
const ciphertext = ref('')
const password = ref('')
const showPassword = ref(false)
const result = ref('')
const resultFormat = ref<'gcm' | 'openssl' | ''>('')
const error = ref<AesDisplayError | null>(null)
const working = ref(false)

const modeOptions = computed(() => [
  { value: 'encrypt' as const, label: t('security.aes.encrypt') },
  { value: 'decrypt' as const, label: t('security.aes.decrypt') },
])

const inputText = computed({
  get: () => (mode.value === 'encrypt' ? plaintext.value : ciphertext.value),
  set: (value: string) => {
    if (mode.value === 'encrypt') plaintext.value = value
    else ciphertext.value = value
  },
})

const errorText = computed(() => {
  switch (error.value) {
    case 'emptyInput':
      return t('security.aes.emptyInput')
    case 'emptyPassword':
      return t('security.aes.emptyPassword')
    case 'invalidFormat':
      return t('security.aes.invalidFormat')
    case 'decryptFailed':
      return t('security.aes.decryptFailed')
    case 'invalidUtf8':
      return t('security.aes.invalidUtf8')
    default:
      return ''
  }
})

const resultFormatLabel = computed(() => {
  if (resultFormat.value === 'gcm') return 'AES-256-GCM'
  if (resultFormat.value === 'openssl') return 'AES-CBC (OpenSSL)'
  return ''
})

const hasContent = computed(
  () =>
    plaintext.value.length > 0 ||
    ciphertext.value.length > 0 ||
    password.value.length > 0 ||
    result.value.length > 0 ||
    error.value !== null,
)

const metaText = computed(() => {
  if (!result.value) return ''
  const chars = t('security.common.chars', { n: [...result.value].length })
  if (mode.value === 'encrypt') return `QY1 · AES-256-GCM · ${chars}`
  return `${resultFormatLabel.value} · ${chars}`
})

async function run() {
  result.value = ''
  resultFormat.value = ''
  error.value = null

  const input = inputText.value
  if (!input || (mode.value === 'decrypt' && !input.trim())) {
    error.value = 'emptyInput'
    return
  }
  if (!password.value) {
    error.value = 'emptyPassword'
    return
  }

  working.value = true
  try {
    if (mode.value === 'encrypt') {
      const output = await encryptText(input, password.value)
      ciphertext.value = output
      result.value = output
      resultFormat.value = 'gcm'
    } else {
      const response = await decryptText(input, password.value)
      if (response.error) {
        error.value = response.error
      } else {
        result.value = response.text
        resultFormat.value = response.format ?? ''
      }
    }
  } finally {
    working.value = false
  }
}

function clearAll() {
  plaintext.value = ''
  ciphertext.value = ''
  password.value = ''
  result.value = ''
  resultFormat.value = ''
  error.value = null
}

watch(mode, () => {
  result.value = ''
  resultFormat.value = ''
  error.value = null
})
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
          <Lock :size="17" />
          {{ t('security.common.input') }}
        </h3>
        <button
          v-if="hasContent"
          type="button"
          class="rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          @click="clearAll"
        >
          {{ t('security.common.clear') }}
        </button>
      </div>

      <div class="mt-3">
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('security.aes.mode') }}
        </p>
        <SegmentedControl v-model="mode" :options="modeOptions" />
      </div>

      <div class="mt-4">
        <label
          for="aes-password"
          class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {{ t('security.aes.password') }}
        </label>
        <div class="relative">
          <input
            id="aes-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="off"
            spellcheck="false"
            :placeholder="t('security.aes.passwordPlaceholder')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 pr-10 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
          <button
            type="button"
            class="tap-target-sm absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            :aria-label="
              showPassword ? t('security.aes.hidePassword') : t('security.aes.showPassword')
            "
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" :size="16" />
            <Eye v-else :size="16" />
          </button>
        </div>
      </div>

      <label
        for="aes-input"
        class="mt-4 mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        {{ mode === 'encrypt' ? t('security.aes.plaintext') : t('security.aes.ciphertext') }}
      </label>
      <textarea
        id="aes-input"
        v-model="inputText"
        spellcheck="false"
        :placeholder="
          mode === 'encrypt'
            ? t('security.aes.plaintextPlaceholder')
            : t('security.aes.ciphertextPlaceholder')
        "
        class="scrollbar-none min-h-[200px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        :class="{ 'font-mono': mode === 'decrypt' }"
      ></textarea>

      <button
        type="button"
        :disabled="working"
        :aria-busy="working"
        class="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
        @click="run"
      >
        <Loader2 v-if="working" :size="16" class="animate-spin" />
        <Unlock v-else-if="mode === 'decrypt'" :size="16" />
        <Lock v-else :size="16" />
        {{
          working
            ? t('security.common.calculating')
            : mode === 'encrypt'
              ? t('security.aes.encrypt')
              : t('security.aes.decrypt')
        }}
      </button>

      <p class="mt-4 flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400">
        <ShieldCheck :size="14" class="mt-0.5 shrink-0" />
        {{ t('security.aes.localHint') }}
      </p>
      <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{{ t('security.aes.hint') }}</p>
      <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{{ t('security.aes.format') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Lock v-if="mode === 'encrypt'" :size="17" />
          <Unlock v-else :size="17" />
          {{ mode === 'encrypt' ? t('security.aes.encrypted') : t('security.aes.decrypted') }}
          <span
            v-if="resultFormatLabel"
            class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            {{ resultFormatLabel }}
          </span>
        </h3>
        <CopyButton
          :active="copiedKey === 'result'"
          :disabled="!result"
          @copy="copy('result', result)"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div
        v-else-if="result"
        class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
          :class="mode === 'encrypt' ? 'font-mono' : 'font-sans'"
          >{{ result }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Loader2 v-if="working" :size="28" class="animate-spin" />
        <Lock v-else :size="30" />
        <p class="text-sm">
          {{ working ? t('security.common.calculating') : t('security.common.empty') }}
        </p>
      </div>

      <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
    </section>
  </div>
</template>
