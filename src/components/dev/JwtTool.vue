<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '@/composables/useI18n'
import CopyButton from '@/components/dev/CopyButton.vue'
import { decodeJwtToken } from '@/utils/devTools'

const { t } = useI18n()
const token = ref('')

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
</script>

<template>
  <div class="space-y-4">
    <div>
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.jwtInput') }}
        </span>
        <textarea
          v-model="token"
          rows="5"
          spellcheck="false"
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
          class="block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        ></textarea>
      </label>
      <p class="mt-4 text-xs text-gray-500 dark:text-gray-400">{{ t('dev.localNote') }}</p>
    </div>

    <p v-if="invalid" class="text-sm text-red-700 dark:text-red-400">{{ t('dev.jwtInvalid') }}</p>

    <div v-if="decoded" class="grid gap-4 lg:grid-cols-2">
      <section class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
        <div class="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/60">
          <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
            {{ t('dev.jwtHeader') }}
          </span>
          <CopyButton :value="headerJson" />
        </div>
        <pre class="scrollbar-thin max-h-[280px] overflow-auto bg-white p-3 text-xs leading-relaxed text-gray-700 dark:bg-gray-900 dark:text-gray-300">{{ headerJson }}</pre>
      </section>

      <section class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
        <div class="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/60">
          <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
            {{ t('dev.jwtPayload') }}
          </span>
          <CopyButton :value="payloadJson" />
        </div>
        <pre class="scrollbar-thin max-h-[280px] overflow-auto bg-white p-3 text-xs leading-relaxed text-gray-700 dark:bg-gray-900 dark:text-gray-300">{{ payloadJson }}</pre>
      </section>
    </div>

    <dl v-if="claims.length" class="space-y-1.5 text-sm">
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
  </div>
</template>
