<script setup lang="ts">
import { ref } from 'vue'
import { LoaderCircle, Wand2 } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { formatSqlText, type SqlDialect } from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'
const { t } = useI18n()

const input = ref('')
const output = ref('')
const dialect = ref<SqlDialect>('sql')
const busy = ref(false)
const errorText = ref('')

const dialectOptions = [
  { value: 'sql', label: 'SQL' },
  { value: 'mysql', label: 'MySQL' },
  { value: 'postgresql', label: 'PostgreSQL' },
  { value: 'sqlite', label: 'SQLite' },
  { value: 'transactsql', label: 'SQL Server' },
]

async function format() {
  if (busy.value || !input.value.trim()) return
  busy.value = true
  errorText.value = ''
  output.value = ''
  try {
    output.value = await formatSqlText(input.value, dialect.value)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <label class="w-48">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.dialect') }}
        </span>
        <SelectField
          :model-value="dialect"
          :options="dialectOptions"
          @update:model-value="dialect = $event as SqlDialect"
        />
      </label>
      <button
        type="button"
        :disabled="busy || !input.trim()"
        class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        @click="format"
      >
        <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
        <Wand2 v-else :size="14" />
        {{ t('dev.format') }}
      </button>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          SQL
        </span>
        <textarea
          v-model="input"
          rows="14"
          spellcheck="false"
          placeholder="select id, name from users where active = 1 order by created_at desc"
          class="scrollbar-thin w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </label>

      <div>
        <div class="mb-1.5 flex items-center justify-between gap-2">
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('dev.output') }}
          </span>
          <CopyButton v-if="output" :value="output" />
        </div>
        <textarea
          :value="output"
          rows="14"
          readonly
          spellcheck="false"
          class="scrollbar-thin w-full resize-y rounded-md border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-xs leading-relaxed text-gray-800 shadow-sm focus:outline-none dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200"
        ></textarea>
      </div>
    </div>

    <p v-if="errorText" class="font-mono text-sm break-all text-red-700 dark:text-red-400">
      {{ errorText }}
    </p>
  </div>
</template>
