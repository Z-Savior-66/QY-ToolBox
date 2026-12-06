<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n, type MessageKey } from '@/composables/useI18n'
import { copyText, selectAllOnFocus } from '@/utils/office/common'
import {
  generatePassword,
  passwordCharsets,
  passwordEntropy,
  passwordStrength,
  type PasswordOptions,
} from '@/utils/office/password'

const { t } = useI18n()

const options = reactive<PasswordOptions>({
  length: 20,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  excludeSimilar: true,
  requireEach: true,
})
const count = ref(5)
const passwords = ref<string[]>([])
const copiedKey = ref('')
const errorText = ref('')
let generateTimer: ReturnType<typeof setTimeout> | null = null
let copyTimer: ReturnType<typeof setTimeout> | null = null

const strengthInfo = computed(() => {
  const entropy = passwordEntropy(options)
  const level = passwordStrength(entropy)
  const map: Record<
    string,
    { labelKey: MessageKey; width: number; bar: string; text: string }
  > = {
    weak: {
      labelKey: 'office.password.strengthWeak',
      width: 25,
      bar: 'bg-red-500',
      text: 'text-red-700 dark:text-red-400',
    },
    fair: {
      labelKey: 'office.password.strengthFair',
      width: 50,
      bar: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-400',
    },
    strong: {
      labelKey: 'office.password.strengthStrong',
      width: 75,
      bar: 'bg-indigo-500',
      text: 'text-indigo-600 dark:text-indigo-400',
    },
    veryStrong: {
      labelKey: 'office.password.strengthVeryStrong',
      width: 100,
      bar: 'bg-green-500',
      text: 'text-green-700 dark:text-green-400',
    },
  }
  return { entropy, ...map[level] }
})

function generate() {
  if (!passwordCharsets(options).length) {
    passwords.value = []
    errorText.value = t('office.password.empty')
    return
  }
  errorText.value = ''
  const total = Math.max(1, Math.min(20, Math.round(count.value) || 1))
  count.value = total
  passwords.value = Array.from({ length: total }, () => generatePassword(options))
}

function scheduleGenerate() {
  if (generateTimer) clearTimeout(generateTimer)
  generateTimer = setTimeout(generate, 120)
}

async function copyValue(key: string, value: string) {
  try {
    await copyText(value)
    copiedKey.value = key
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedKey.value = ''
    }, 2000)
  } catch {
    errorText.value = t('office.common.copyFailed')
  }
}

function copyAll() {
  if (!passwords.value.length) return
  void copyValue('all', passwords.value.join('\n'))
}

watch(options, scheduleGenerate, { deep: true })
watch(count, scheduleGenerate)

onMounted(generate)

onBeforeUnmount(() => {
  if (generateTimer) clearTimeout(generateTimer)
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
    <section class="space-y-5 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div>
        <div class="mb-1 flex items-center justify-between text-sm">
          <span class="font-medium text-gray-700 dark:text-gray-300">{{ t('office.password.length') }}</span>
          <span class="font-mono text-gray-500 dark:text-gray-400">{{ options.length }}</span>
        </div>
        <input
          v-model.number="options.length"
          type="range"
          min="4"
          max="128"
          step="1"
          class="w-full accent-indigo-600"
        />
        <div class="mt-2 flex items-center gap-2">
          <input
            v-model.number="options.length"
            type="number"
            min="4"
            max="128"
            class="w-24 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          />
          <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('office.common.charCount', { n: options.length }) }}</span>
        </div>
      </div>

      <label class="block">
        <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('office.password.count') }}
        </span>
        <input
          v-model.number="count"
          type="number"
          min="1"
          max="20"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        />
      </label>

      <div class="space-y-3 border-t border-gray-100 pt-4 dark:border-gray-800">
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.upper') }}</span>
          <ToggleSwitch v-model="options.upper" />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.lower') }}</span>
          <ToggleSwitch v-model="options.lower" />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.digits') }}</span>
          <ToggleSwitch v-model="options.digits" />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.symbols') }}</span>
          <ToggleSwitch v-model="options.symbols" />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.excludeSimilar') }}</span>
          <ToggleSwitch v-model="options.excludeSimilar" />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>{{ t('office.password.requireEach') }}</span>
          <ToggleSwitch v-model="options.requireEach" />
        </label>
      </div>

      <div>
        <div class="mb-1.5 flex items-center justify-between text-sm">
          <span class="font-medium text-gray-700 dark:text-gray-300">{{ t('office.password.strength') }}</span>
          <span class="font-medium" :class="strengthInfo.text">{{ t(strengthInfo.labelKey) }}</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            class="h-full rounded-full transition-[width,background-color] duration-300"
            :class="strengthInfo.bar"
            :style="{ width: `${strengthInfo.width}%` }"
          ></div>
        </div>
        <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ t('office.password.entropy', { n: strengthInfo.entropy }) }}
        </p>
      </div>

      <p class="flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400">
        <ShieldCheck :size="14" class="mt-0.5 shrink-0" />
        {{ t('office.password.hint') }}
      </p>
      <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
    </section>

    <section class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <h3 class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <KeyRound :size="17" />
          {{ t('office.password.result') }}
        </h3>
      </div>

      <div v-if="passwords.length" class="space-y-2">
        <div
          v-for="(password, index) in passwords"
          :key="`${index}-${password}`"
          class="group flex items-center gap-3 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-800 dark:bg-gray-800/50"
        >
          <span class="w-5 shrink-0 text-right font-mono text-xs text-gray-500 dark:text-gray-400">
            {{ index + 1 }}
          </span>
          <code class="min-w-0 flex-1 break-all font-mono text-sm text-gray-800 select-all dark:text-gray-200">
            {{ password }}
          </code>
          <button
            type="button"
            class="tap-target-sm relative shrink-0 rounded-md p-1.5 text-gray-500 transition dark:text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            :aria-label="t('office.common.copy')"
            @click="copyValue(String(index), password)"
          >
            <Check v-if="copiedKey === String(index)" :size="15" class="text-green-700 dark:text-green-400" />
            <Copy v-else :size="15" />
          </button>
        </div>
      </div>
      <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-gray-500 dark:text-gray-400">
        <KeyRound :size="30" />
        <p class="text-sm">{{ errorText || t('office.password.empty') }}</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          :disabled="!passwords.length"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="generate"
        >
          <RefreshCw :size="14" />
          {{ t('office.password.generate') }}
        </button>
        <button
          type="button"
          :disabled="!passwords.length"
          class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="copyAll"
        >
          <Check v-if="copiedKey === 'all'" :size="14" />
          <Copy v-else :size="14" />
          {{ copiedKey === 'all' ? t('office.common.copied') : t('office.password.copyAll') }}
        </button>
      </div>
    </section>
  </div>
</template>
