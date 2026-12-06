<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link, Unlink } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import CopyButton from '@/components/digital/CopyButton.vue'
import { useI18n } from '@/composables/useI18n'
import { useCopyFeedback } from '@/composables/useCopyFeedback'
import { decodeUrl, encodeUrl, type UrlEncodeScope } from '@/utils/security/urlCodec'

const props = defineProps<{ feature: string }>()

const { t } = useI18n()
const { copiedKey, copy } = useCopyFeedback()

const encodeMode = computed(() => props.feature === 'url')

const input = ref('')
const scope = ref<UrlEncodeScope>('component')
const plusAsSpace = ref(true)

const scopeOptions = computed(() => [
  { value: 'component' as const, label: t('security.url.component') },
  { value: 'uri' as const, label: t('security.url.uri') },
])

const result = computed(() =>
  encodeMode.value
    ? encodeUrl(input.value, scope.value)
    : decodeUrl(input.value, plusAsSpace.value),
)

const errorText = computed(() => {
  if (!result.value.error) return ''
  return t(encodeMode.value ? 'security.url.invalidEncode' : 'security.url.invalidDecode')
})

const resultText = computed(() => (errorText.value ? '' : result.value.value))

const metaText = computed(() => {
  if (!resultText.value) return ''
  return t('security.common.chars', { n: [...resultText.value].length })
})

function clearInput() {
  input.value = ''
}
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
          <Link v-if="encodeMode" :size="17" />
          <Unlink v-else :size="17" />
          {{ t('security.common.input') }}
        </h3>
        <button
          v-if="input"
          type="button"
          class="rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          @click="clearInput"
        >
          {{ t('security.common.clear') }}
        </button>
      </div>

      <textarea
        v-model="input"
        spellcheck="false"
        :placeholder="
          encodeMode ? t('security.url.textPlaceholder') : t('security.url.encodedPlaceholder')
        "
        class="scrollbar-none mt-3 min-h-[240px] w-full flex-1 resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
      ></textarea>

      <div v-if="encodeMode" class="mt-4">
        <p class="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('security.url.mode') }}
        </p>
        <SegmentedControl v-model="scope" :options="scopeOptions" />
      </div>
      <label v-else class="mt-4 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <ToggleSwitch v-model="plusAsSpace" />
        {{ t('security.url.plusAsSpace') }}
      </label>

      <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">{{ t('security.url.hint') }}</p>
    </section>

    <section
      class="flex flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          class="inline-flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100"
        >
          <Link v-if="encodeMode" :size="17" />
          <Unlink v-else :size="17" />
          {{ encodeMode ? t('security.url.encoded') : t('security.url.decoded') }}
        </h3>
        <CopyButton
          :active="copiedKey === 'result'"
          :disabled="!resultText"
          @copy="copy('result', resultText)"
        />
      </div>

      <p v-if="errorText" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div
        v-else-if="resultText"
        class="scrollbar-none mt-3 min-h-[240px] flex-1 overflow-auto rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40"
      >
        <pre
          class="text-sm leading-6 break-all whitespace-pre-wrap text-gray-800 select-all dark:text-gray-200"
          :class="encodeMode ? 'font-mono' : 'font-sans'"
          >{{ resultText }}</pre>
      </div>
      <div
        v-else
        class="mt-3 flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 text-gray-500 dark:border-gray-800 dark:text-gray-400"
      >
        <Link v-if="encodeMode" :size="30" />
        <Unlink v-else :size="30" />
        <p class="text-sm">{{ t('security.common.empty') }}</p>
      </div>

      <p v-if="metaText" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{{ metaText }}</p>
    </section>
  </div>
</template>
