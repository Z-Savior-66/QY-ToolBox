<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRightLeft, LoaderCircle } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import HandoffMenu from '@/components/HandoffMenu.vue'
import { useI18n } from '@/composables/useI18n'
import {
  type HandoffInit,
  type HandoffMeta,
} from '@/composables/useToolHandoff'
import {
  convertStructured,
  type StructuredDirection,
  type StructuredFeature,
} from '@/utils/devTools'
import { selectAllOnFocus } from '@/utils/office/common'
const props = defineProps<{ feature: StructuredFeature }>()
const { t } = useI18n()

const direction = ref<StructuredDirection>('toJson')
const input = ref('')
const output = ref('')
const busy = ref(false)
const errorText = ref('')

const formatName = computed(() =>
  props.feature === 'yamlJson' ? 'YAML' : props.feature === 'xmlJson' ? 'XML' : 'TOML',
)

const directionOptions = computed(() => [
  { value: 'toJson' as const, label: `${formatName.value} → JSON` },
  { value: 'fromJson' as const, label: `JSON → ${formatName.value}` },
])

watch(
  () => props.feature,
  () => {
    direction.value = 'toJson'
    input.value = ''
    output.value = ''
    errorText.value = ''
  },
)

async function convert() {
  if (busy.value || !input.value.trim()) return
  busy.value = true
  errorText.value = ''
  output.value = ''
  try {
    output.value = await convertStructured(props.feature, direction.value, input.value)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    busy.value = false
  }
}

const handoffMeta = computed<HandoffMeta | null>(() =>
  output.value
    ? { kind: direction.value === 'toJson' ? 'json' : 'text', count: 1 }
    : null,
)

function buildHandoff(): HandoffInit {
  if (!output.value) throw new Error('没有可发送的内容')
  const kind = direction.value === 'toJson' ? 'json' : 'text'
  if (kind === 'json') return { kind, text: output.value, name: 'converted.json' }
  const ext = props.feature === 'yamlJson' ? 'yaml' : props.feature === 'xmlJson' ? 'xml' : 'toml'
  return { kind, text: output.value, name: `converted.${ext}` }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <SegmentedControl
        v-model="direction"
        :options="directionOptions"
        :full-width="false"
        :disabled="busy"
      />
      <button
        type="button"
        :disabled="busy || !input.trim()"
        class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        @click="convert"
      >
        <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
        <ArrowRightLeft v-else :size="14" />
        {{ t('dev.convert') }}
      </button>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ direction === 'toJson' ? formatName : 'JSON' }}
        </span>
        <textarea
          v-model="input"
          rows="14"
          spellcheck="false"
          class="scrollbar-thin w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          @focus="selectAllOnFocus"
        ></textarea>
      </label>

      <div>
        <div class="mb-1.5 flex items-center justify-between gap-2">
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ direction === 'toJson' ? 'JSON' : formatName }}
          </span>
          <div v-if="output" class="flex items-center gap-1.5">
            <HandoffMenu
              :source="`dev/${props.feature}`"
              :meta="handoffMeta"
              :build="buildHandoff"
              compact
            />
            <CopyButton :value="output" />
          </div>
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
