<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/dev/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { generateUlid, generateUuid } from '@/utils/devTools'

const { t } = useI18n()

const type = ref<'uuid' | 'ulid'>('uuid')
const count = ref(5)
const items = ref<string[]>([])

const typeOptions = computed(() => [
  { value: 'uuid' as const, label: t('dev.uuidV4') },
  { value: 'ulid' as const, label: t('dev.ulid') },
])

const countOptions = [
  { value: 1, label: '1' },
  { value: 5, label: '5' },
  { value: 10, label: '10' },
]

async function generate() {
  if (type.value === 'uuid') {
    items.value = Array.from({ length: count.value }, () => generateUuid())
    return
  }
  const next: string[] = []
  for (let index = 0; index < count.value; index++) {
    next.push(await generateUlid())
  }
  items.value = next
}

function changeType(value: 'uuid' | 'ulid') {
  type.value = value
  void generate()
}

onMounted(() => {
  void generate()
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end gap-3">
      <div class="min-w-[200px] flex-1">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.type') }}
        </span>
        <SegmentedControl :model-value="type" :options="typeOptions" @update:model-value="changeType" />
      </div>
      <label class="w-24">
        <span class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('dev.count') }}
        </span>
        <SelectField
          :model-value="count"
          :options="countOptions"
          @update:model-value="count = Number($event)"
        />
      </label>
      <button
        type="button"
        class="inline-flex h-[38px] items-center gap-1.5 rounded-md bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-700"
        @click="generate"
      >
        <RefreshCw :size="14" />
        {{ t('dev.generate') }}
      </button>
    </div>

    <ul class="space-y-1.5">
      <li
        v-for="(item, index) in items"
        :key="`${item}-${index}`"
        class="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
      >
        <code class="min-w-0 flex-1 truncate font-mono text-sm text-gray-800 dark:text-gray-200">
          {{ item }}
        </code>
        <CopyButton :value="item" />
      </li>
    </ul>

    <div v-if="items.length > 1" class="flex justify-end">
      <CopyButton :value="items.join('\n')" :label="t('dev.copyAll')" />
    </div>
  </div>
</template>
