<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeftRight, Ruler } from 'lucide-vue-next'
import SelectField from '@/components/SelectField.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { selectAllOnFocus } from '@/utils/office/common'
import { convertUnit, formatResult, parseInputValue, type UnitDef } from '@/utils/unit/convert'
import { UNIT_CATEGORIES } from '@/utils/unit/units'

const props = defineProps<{ feature: string }>()

const { t, locale } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const category = computed(
  () => UNIT_CATEGORIES.find((item) => item.key === props.feature) ?? UNIT_CATEGORIES[0],
)

const fromKey = ref(category.value.defaultFrom)
const toKey = ref(category.value.defaultTo)
const fromText = ref('1')
const toText = ref('')

/** 当前正在编辑的一侧，另一侧随之重算 */
const activeSide = ref<'from' | 'to'>('from')

function unitLabel(item: UnitDef) {
  const name = locale.value === 'zh' ? item.name.zh : item.name.en
  return `${name} (${item.symbol})`
}

const options = computed(() =>
  category.value.units.map((item) => ({ value: item.key, label: unitLabel(item) })),
)

const fromUnit = computed(
  () => category.value.units.find((item) => item.key === fromKey.value) ?? category.value.units[0],
)
const toUnit = computed(
  () => category.value.units.find((item) => item.key === toKey.value) ?? category.value.units[1],
)

/** 当前编辑侧的原文；另一侧由 recompute 生成 */
const currentText = computed(() => (activeSide.value === 'from' ? fromText.value : toText.value))

/** 输入了内容但无法解析为数字时提示格式错误 */
const invalid = computed(
  () => currentText.value.trim() !== '' && parseInputValue(currentText.value) === null,
)

/** 切换分类时重置单位对，避免 key 不存在 */
watch(category, (next) => {
  fromKey.value = next.defaultFrom
  toKey.value = next.defaultTo
  fromText.value = '1'
  toText.value = ''
  activeSide.value = 'from'
})

/** 用当前源值重算另一侧，单位或编辑侧变化时保持两侧一致 */
function recompute() {
  if (activeSide.value === 'from') {
    const value = parseInputValue(fromText.value)
    toText.value =
      value === null ? '' : formatResult(convertUnit(value, fromUnit.value, toUnit.value))
  } else {
    const value = parseInputValue(toText.value)
    fromText.value =
      value === null ? '' : formatResult(convertUnit(value, toUnit.value, fromUnit.value))
  }
}

watch([fromKey, toKey], recompute, { immediate: true })

function onFromInput() {
  activeSide.value = 'from'
  recompute()
}

function onToInput() {
  activeSide.value = 'to'
  recompute()
}

function swapUnits() {
  const previousFrom = fromKey.value
  fromKey.value = toKey.value
  toKey.value = previousFrom
  const previousText = fromText.value
  fromText.value = toText.value
  toText.value = previousText
  activeSide.value = 'from'
  recompute()
}

/** 全部单位对照：以当前源值为基准换算到同类所有单位 */
const allRows = computed(() => {
  const value = parseInputValue(activeSide.value === 'from' ? fromText.value : toText.value)
  if (value === null) return []
  const source = activeSide.value === 'from' ? fromUnit.value : toUnit.value
  return category.value.units.map((item) => ({
    key: item.key,
    label: unitLabel(item),
    value: formatResult(convertUnit(value, source, item)),
  }))
})

function clearAll() {
  fromText.value = ''
  toText.value = ''
  activeSide.value = 'from'
}
</script>

<template>
  <div class="space-y-5">
    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Ruler :size="17" />
          {{ t('unit.common.value') }}
        </h3>
        <button
          v-if="fromText || toText"
          type="button"
          class="rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          @click="clearAll"
        >
          {{ t('digital.common.clear') }}
        </button>
      </div>

      <div class="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div class="space-y-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('unit.common.from') }}
            </span>
            <SelectField v-model="fromKey" :options="options" />
          </label>
          <input
            v-model="fromText"
            type="text"
            inputmode="decimal"
            spellcheck="false"
            :aria-label="t('unit.common.from')"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-base text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            @focus="selectAllOnFocus"
            @input="onFromInput"
          />
        </div>

        <button
          type="button"
          class="tap-target-sm relative mx-auto mb-1 rounded-md border border-gray-300 bg-white p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          :aria-label="t('unit.common.swap')"
          @click="swapUnits"
        >
          <ArrowLeftRight :size="16" />
        </button>

        <div class="space-y-2">
          <label class="block">
            <span class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('unit.common.to') }}
            </span>
            <SelectField v-model="toKey" :options="options" />
          </label>
          <div class="relative">
            <input
              v-model="toText"
              type="text"
              inputmode="decimal"
              spellcheck="false"
              :aria-label="t('unit.common.to')"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 pr-9 font-mono text-base text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
              @input="onToInput"
            />
            <span class="absolute inset-y-0 right-1.5 flex items-center">
              <CopyButton
                :active="copiedKey === 'result'"
                :disabled="!toText"
                @copy="copy('result', toText)"
              />
            </span>
          </div>
        </div>
      </div>

      <p v-if="invalid" class="mt-3 text-sm text-red-700 dark:text-red-400">
        {{ t('unit.common.invalid') }}
      </p>
      <p v-else class="mt-3 text-xs text-gray-500 dark:text-gray-400">
        {{ t('unit.common.hint') }}
      </p>
    </section>

    <section
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
        {{ t('unit.common.allUnits') }}
      </h3>

      <div v-if="allRows.length" class="mt-4 grid gap-2 sm:grid-cols-2">
        <div
          v-for="row in allRows"
          :key="row.key"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
          :class="{
            'border-indigo-200 bg-indigo-50/60 dark:border-indigo-900 dark:bg-indigo-950/30':
              row.key === fromKey,
          }"
        >
          <div class="min-w-0 flex-1">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ row.label }}</p>
            <p class="mt-0.5 font-mono text-sm break-all text-gray-900 dark:text-gray-100">
              {{ row.value }}
            </p>
          </div>
          <CopyButton
            :active="copiedKey === `unit-${row.key}`"
            :disabled="!row.value"
            @copy="copy(`unit-${row.key}`, row.value)"
          />
        </div>
      </div>
      <div
        v-else
        class="mt-4 flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Ruler :size="26" />
        <p class="text-sm">{{ t('unit.common.empty') }}</p>
      </div>
    </section>
  </div>
</template>
