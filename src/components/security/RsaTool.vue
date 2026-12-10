<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { KeyRound, Loader2, Lock, ShieldCheck, Unlock } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import {
  RsaError,
  generateRsaKeyPair,
  rsaDecrypt,
  rsaEncrypt,
  rsaPlaintextLimit,
  type RsaPadding,
} from '@/utils/security/rsa'

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

type RsaMode = 'generate' | 'encrypt' | 'decrypt'
type RsaDisplayError =
  | 'emptyInput'
  | 'emptyKey'
  | 'key'
  | 'tooLong'
  | 'decrypt'
  | 'format'
  | ''

const mode = ref<RsaMode>('generate')
const keySize = ref('2048')
const privateKey = ref('')
const publicKey = ref('')
const padding = ref<RsaPadding>('oaep')
const plaintext = ref('')
const ciphertext = ref('')
const output = ref('')
const error = ref<RsaDisplayError>('')
const errorLimit = ref(0)
const working = ref(false)
const generated = ref(false)
const limit = ref<number | null>(null)
let limitTimer: number | undefined

const modeOptions = computed(() => [
  { value: 'generate' as const, label: t('security.rsa.generate') },
  { value: 'encrypt' as const, label: t('security.rsa.encrypt') },
  { value: 'decrypt' as const, label: t('security.rsa.decrypt') },
])

const keySizeOptions = [
  { value: '1024', label: '1024 bit' },
  { value: '2048', label: '2048 bit' },
  { value: '3072', label: '3072 bit' },
  { value: '4096', label: '4096 bit' },
]

const paddingOptions = computed(() => [
  { value: 'oaep' as const, label: t('security.rsa.oaep') },
  { value: 'pkcs1' as const, label: t('security.rsa.pkcs1') },
])

const inputValue = computed({
  get: () => (mode.value === 'encrypt' ? plaintext.value : ciphertext.value),
  set: (value: string) => {
    if (mode.value === 'encrypt') plaintext.value = value
    else ciphertext.value = value
  },
})

const inputKey = computed({
  get: () => (mode.value === 'encrypt' ? publicKey.value : privateKey.value),
  set: (value: string) => {
    if (mode.value === 'encrypt') publicKey.value = value
    else privateKey.value = value
  },
})

const errorText = computed(() => {
  switch (error.value) {
    case 'emptyInput':
      return mode.value === 'encrypt'
        ? t('security.aes.emptyInput')
        : t('security.rsa.cipherInvalid')
    case 'emptyKey':
      return t('security.rsa.emptyKey')
    case 'key':
      return t('security.rsa.invalidKey')
    case 'tooLong':
      return t('security.rsa.tooLong', { n: errorLimit.value })
    case 'decrypt':
      return t('security.rsa.decryptFailed')
    case 'format':
      return t('security.rsa.cipherInvalid')
    default:
      return ''
  }
})

const resultLabel = computed(() =>
  mode.value === 'encrypt' ? t('security.rsa.ciphertext') : t('security.rsa.decrypted'),
)

function resetResult() {
  output.value = ''
  error.value = ''
  errorLimit.value = 0
}

async function generate() {
  working.value = true
  generated.value = false
  resetResult()
  try {
    const pair = await generateRsaKeyPair(Number(keySize.value))
    privateKey.value = pair.privateKey
    publicKey.value = pair.publicKey
    generated.value = true
  } catch {
    error.value = 'key'
  } finally {
    working.value = false
  }
}

async function encrypt() {
  resetResult()
  if (!plaintext.value) {
    error.value = 'emptyInput'
    return
  }
  if (!publicKey.value.trim()) {
    error.value = 'emptyKey'
    return
  }
  working.value = true
  try {
    const result = await rsaEncrypt(plaintext.value, publicKey.value, padding.value)
    output.value = result
    ciphertext.value = result
  } catch (cause) {
    if (cause instanceof RsaError) {
      error.value = cause.code
      errorLimit.value = cause.limit ?? 0
    } else {
      error.value = 'key'
    }
  } finally {
    working.value = false
  }
}

async function decrypt() {
  resetResult()
  if (!ciphertext.value.trim()) {
    error.value = 'emptyInput'
    return
  }
  if (!privateKey.value.trim()) {
    error.value = 'emptyKey'
    return
  }
  working.value = true
  try {
    output.value = await rsaDecrypt(ciphertext.value, privateKey.value, padding.value)
  } catch (cause) {
    if (cause instanceof RsaError) error.value = cause.code
    else error.value = 'decrypt'
  } finally {
    working.value = false
  }
}

function run() {
  if (mode.value === 'encrypt') void encrypt()
  else if (mode.value === 'decrypt') void decrypt()
}

async function refreshLimit() {
  if (!publicKey.value.trim()) {
    limit.value = null
    return
  }
  try {
    limit.value = await rsaPlaintextLimit(publicKey.value, padding.value)
  } catch {
    limit.value = null
  }
}

function scheduleLimit() {
  if (limitTimer) window.clearTimeout(limitTimer)
  limitTimer = window.setTimeout(() => void refreshLimit(), 300)
}

watch(mode, () => {
  resetResult()
})

watch([publicKey, padding], scheduleLimit)

onBeforeUnmount(() => {
  if (limitTimer) window.clearTimeout(limitTimer)
})
</script>

<template>
  <div class="space-y-5">
    <div class="max-w-md">
      <SegmentedControl v-model="mode" :options="modeOptions" />
    </div>

    <section
      v-if="mode === 'generate'"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('security.rsa.keySize') }}
          </span>
          <SelectField v-model="keySize" :options="keySizeOptions" />
        </label>
        <button
          type="button"
          :disabled="working"
          :aria-busy="working"
          class="inline-flex items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
          @click="generate"
        >
          <Loader2 v-if="working" :size="15" class="animate-spin" />
          <KeyRound v-else :size="15" />
          {{ working ? t('security.rsa.generating') : t('security.rsa.generateKey') }}
        </button>
      </div>

      <p
        v-if="generated"
        class="mt-3 inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"
      >
        <ShieldCheck :size="15" />
        {{ t('security.rsa.generated', { bits: keySize }) }}
      </p>
      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('security.rsa.privateKey') }}
            </span>
            <CopyButton
              :active="copiedKey === 'private'"
              :disabled="!privateKey"
              @copy="copy('private', privateKey)"
            />
          </div>
          <textarea
            v-model="privateKey"
            spellcheck="false"
            :placeholder="t('security.rsa.privatePlaceholder')"
            class="scrollbar-none h-[180px] w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </div>
        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('security.rsa.publicKey') }}
            </span>
            <CopyButton
              :active="copiedKey === 'public'"
              :disabled="!publicKey"
              @copy="copy('public', publicKey)"
            />
          </div>
          <textarea
            v-model="publicKey"
            spellcheck="false"
            :placeholder="t('security.rsa.publicPlaceholder')"
            class="scrollbar-none h-[180px] w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </div>
      </div>
    </section>

    <div v-else class="grid gap-5 lg:grid-cols-2">
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Lock v-if="mode === 'encrypt'" :size="17" />
            <Unlock v-else :size="17" />
            {{
              mode === 'encrypt' ? t('security.rsa.encrypt') : t('security.rsa.decrypt')
            }}
          </h3>
        </div>

        <label class="mt-4 mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ mode === 'encrypt' ? t('security.rsa.publicKey') : t('security.rsa.privateKey') }}
        </label>
        <textarea
          v-model="inputKey"
          spellcheck="false"
          :placeholder="
            mode === 'encrypt'
              ? t('security.rsa.publicPlaceholder')
              : t('security.rsa.privatePlaceholder')
          "
          class="scrollbar-none h-[130px] w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>

        <p class="mt-4 mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('security.rsa.padding') }}
        </p>
        <SegmentedControl v-model="padding" :options="paddingOptions" />

        <label class="mt-4 mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{
            mode === 'encrypt' ? t('security.rsa.plaintext') : t('security.rsa.ciphertext')
          }}
        </label>
        <textarea
          v-model="inputValue"
          spellcheck="false"
          :placeholder="
            mode === 'encrypt'
              ? t('security.rsa.plaintextPlaceholder')
              : t('security.rsa.cipherPlaceholder')
          "
          class="scrollbar-none min-h-[180px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          :class="{ 'font-mono': mode === 'decrypt' }"
          @focus="selectAllOnFocus"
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
                ? t('security.rsa.encryptAction')
                : t('security.rsa.decryptAction')
          }}
        </button>

        <p
          v-if="mode === 'encrypt' && limit !== null"
          class="mt-3 text-xs text-gray-500 dark:text-gray-400"
        >
          {{ t('security.rsa.limit', { n: limit }) }}
        </p>
      </section>

      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <KeyRound :size="17" />
            {{ resultLabel }}
          </h3>
          <CopyButton
            :active="copiedKey === 'result'"
            :disabled="!output"
            @copy="copy('result', output)"
          />
        </div>

        <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

        <div
          v-else-if="output"
          class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
        >
          <pre
            class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
            :class="mode === 'encrypt' ? 'font-mono' : 'font-sans'"
            >{{ output }}</pre>
        </div>
        <div
          v-else
          class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 px-4 text-center text-gray-500 dark:border-gray-800 dark:text-gray-400"
        >
          <Loader2 v-if="working" :size="28" class="animate-spin" />
          <KeyRound v-else :size="30" />
          <p class="text-sm">
            {{ working ? t('security.common.calculating') : t('security.common.empty') }}
          </p>
        </div>
      </section>
    </div>
  </div>
</template>
