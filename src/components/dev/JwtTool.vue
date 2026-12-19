<script setup lang="ts">
import { computed, ref } from 'vue'
import { Braces, Clock, Download, Eye, EyeOff, FileJson, KeyRound, LoaderCircle } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { decodeJwtToken, signJwt, type JwtAlgorithm } from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

type JwtMode = 'parse' | 'sign'

const mode = ref<JwtMode>('parse')
const token = ref('')
const showSecret = ref(false)

const modeOptions = computed(() => [
  { value: 'parse' as const, label: t('dev.jwt.modeParse') },
  { value: 'sign' as const, label: t('dev.jwt.modeSign') },
])

interface ClaimRow {
  label: string
  value: string
  danger?: boolean
}

const decoded = computed(() => {
  if (!token.value.trim()) return null
  try {
    return decodeJwtToken(token.value)
  } catch {
    return null
  }
})

const invalid = computed(() => token.value.trim().length > 0 && !decoded.value)
const headerJson = computed(() => (decoded.value ? JSON.stringify(decoded.value.header, null, 2) : ''))
const payloadJson = computed(() =>
  decoded.value ? JSON.stringify(decoded.value.payload, null, 2) : '',
)

function formatTime(value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return new Date(value * 1000).toLocaleString()
}

const claims = computed<ClaimRow[]>(() => {
  const payload = decoded.value?.payload
  if (!payload) return []
  const rows: ClaimRow[] = []
  const issued = formatTime(payload.iat)
  if (issued) rows.push({ label: t('dev.jwtIssued'), value: issued })
  const notBefore = formatTime(payload.nbf)
  if (notBefore) rows.push({ label: t('dev.jwtNotBefore'), value: notBefore })
  const expires = formatTime(payload.exp)
  if (expires) {
    const expired = typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()
    rows.push({
      label: t('dev.jwtExpires'),
      value: expired ? `${expires} · ${t('dev.jwtExpired')}` : expires,
      danger: expired,
    })
  }
  return rows
})

// 签发
const algorithm = ref<JwtAlgorithm>('HS256')
const secret = ref('')
const privateKey = ref('')
const payloadInput = ref('')
const payloadPlaceholder = `{
  "sub": "user_1001",
  "name": "清砚",
  "admin": true
}`
const addIssuedAt = ref(true)
const expiresIn = ref(3600)
const signing = ref(false)
const signToken = ref('')
const signError = ref('')

const algorithmOptions = ['HS256', 'HS384', 'HS512', 'RS256', 'RS384', 'RS512'].map((value) => ({
  value,
  label: value,
}))

const isRsa = computed(() => algorithm.value.startsWith('RS'))

async function generate() {
  signError.value = ''
  signToken.value = ''
  if (isRsa.value ? !privateKey.value.trim() : !secret.value) {
    signError.value = t('dev.jwt.signEmpty')
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(payloadInput.value)
  } catch {
    signError.value = t('dev.jwt.invalidPayload')
    return
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    signError.value = t('dev.jwt.invalidPayload')
    return
  }
  const now = Math.floor(Date.now() / 1000)
  const payload = { ...(parsed as Record<string, unknown>) }
  if (addIssuedAt.value && typeof payload.iat !== 'number') payload.iat = now
  const lifetime = Number(expiresIn.value) || 0
  if (lifetime > 0 && typeof payload.exp !== 'number') payload.exp = now + lifetime

  signing.value = true
  try {
    signToken.value = await signJwt(payload, {
      algorithm: algorithm.value,
      secret: secret.value,
      privateKey: privateKey.value,
    })
  } catch {
    signError.value = t('dev.jwt.signFailed')
  } finally {
    signing.value = false
  }
}

function downloadToken() {
  if (!signToken.value) return
  const blob = new Blob([signToken.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'token.jwt'
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="space-y-4">
    <div class="max-w-md">
      <SegmentedControl v-model="mode" :options="modeOptions" />
    </div>

    <template v-if="mode === 'parse'">
      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <KeyRound :size="17" />
            {{ t('dev.jwtInput') }}
          </h3>
        </div>
        <textarea
          v-model="token"
          rows="5"
          spellcheck="false"
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
          class="scrollbar-none mt-3 block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
        <p v-if="invalid" class="mt-3 text-sm text-red-700 dark:text-red-400">
          {{ t('dev.jwtInvalid') }}
        </p>
      </section>

      <div v-if="decoded" class="grid gap-4 lg:grid-cols-2">
        <section
          class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <div class="flex items-center justify-between gap-2">
            <h3
              class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
            >
              <Braces :size="17" />
              {{ t('dev.jwtHeader') }}
            </h3>
            <CopyButton :value="headerJson" />
          </div>
          <pre
            class="scrollbar-none mt-3 max-h-[280px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-700 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-300"
            >{{ headerJson }}</pre>
        </section>

        <section
          class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <div class="flex items-center justify-between gap-2">
            <h3
              class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
            >
              <FileJson :size="17" />
              {{ t('dev.jwtPayload') }}
            </h3>
            <CopyButton :value="payloadJson" />
          </div>
          <pre
            class="scrollbar-none mt-3 max-h-[280px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-700 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-300"
            >{{ payloadJson }}</pre>
        </section>
      </div>

      <section
        v-if="claims.length"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <Clock :size="17" />
            {{ t('dev.jwt.timeClaims') }}
          </h3>
        </div>
        <dl
          class="mt-3 space-y-1.5 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm dark:border-gray-800 dark:bg-gray-800/40"
        >
          <div
            v-for="row in claims"
            :key="row.label"
            class="flex items-baseline justify-between gap-4"
          >
            <dt class="text-gray-500 dark:text-gray-400">{{ row.label }}</dt>
            <dd
              class="text-right tabular-nums"
              :class="row.danger ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'"
            >
              {{ row.value }}
            </dd>
          </div>
        </dl>
      </section>
    </template>

    <template v-else>
      <section
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('dev.jwt.algorithm') }}
            </span>
            <SelectField v-model="algorithm" :options="algorithmOptions" />
          </label>

          <label v-if="!isRsa" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('dev.jwt.secret') }}
            </span>
            <div class="relative">
              <input
                v-model="secret"
                :type="showSecret ? 'text' : 'password'"
                spellcheck="false"
                autocomplete="off"
                :placeholder="t('dev.jwt.secretPlaceholder')"
                class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 pr-9 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                @focus="selectAllOnFocus"
              />
              <button
                type="button"
                class="absolute top-1/2 right-1 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
                :aria-label="showSecret ? t('dev.hideKey') : t('dev.showKey')"
                :title="showSecret ? t('dev.hideKey') : t('dev.showKey')"
                @click="showSecret = !showSecret"
              >
                <EyeOff v-if="showSecret" :size="15" />
                <Eye v-else :size="15" />
              </button>
            </div>
          </label>
        </div>

        <label v-if="isRsa" class="mt-3 block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.jwt.privateKey') }}
          </span>
          <textarea
            v-model="privateKey"
            rows="6"
            spellcheck="false"
            :placeholder="t('dev.jwt.privateKeyPlaceholder')"
            class="block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </label>

        <label class="mt-3 block">
          <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.jwt.payloadInput') }}
          </span>
          <textarea
            v-model="payloadInput"
            rows="7"
            spellcheck="false"
            :placeholder="payloadPlaceholder"
            class="block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
          ></textarea>
        </label>

        <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <ToggleSwitch v-model="addIssuedAt" />
            {{ t('dev.jwt.addIssuedAt') }}
          </label>
          <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <span>{{ t('dev.jwt.expiresIn') }}</span>
            <input
              v-model.number="expiresIn"
              type="number"
              min="0"
              class="w-24 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
        </div>

        <p v-if="signError" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ signError }}</p>

        <div class="mt-4 flex justify-end">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            :disabled="signing"
            @click="generate"
          >
            <LoaderCircle v-if="signing" :size="15" class="animate-spin" />
            {{ t('dev.jwt.generate') }}
          </button>
        </div>
      </section>

      <section
        v-if="signToken"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h3
            class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
          >
            <KeyRound :size="17" />
            {{ t('dev.jwt.output') }}
          </h3>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              @click="downloadToken"
            >
              <Download :size="14" />
              {{ t('dev.jwt.download') }}
            </button>
            <CopyButton :value="signToken" />
          </div>
        </div>
        <pre
          class="scrollbar-none mt-3 max-h-[220px] overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-gray-800 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-200"
          >{{ signToken }}</pre>
      </section>
    </template>
  </div>
</template>
