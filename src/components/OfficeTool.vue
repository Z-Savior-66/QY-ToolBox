<script setup lang="ts">
import { computed, ref } from 'vue'
import { OFFICE_FEATURES } from '@/utils/officeFeatures'
import { useI18n } from '@/composables/useI18n'
import QrGenerator from '@/components/office/QrGenerator.vue'
import QrReader from '@/components/office/QrReader.vue'
import BarcodeGenerator from '@/components/office/BarcodeGenerator.vue'
import BarcodeReader from '@/components/office/BarcodeReader.vue'
import InvoiceTool from '@/components/office/InvoiceTool.vue'
import OfficeTextTool from '@/components/office/OfficeTextTool.vue'
import OcrTool from '@/components/office/OcrTool.vue'
import TextToImageTool from '@/components/office/TextToImageTool.vue'
import MarkdownTool from '@/components/office/MarkdownTool.vue'
import ArchiveTool from '@/components/office/ArchiveTool.vue'
import PasswordTool from '@/components/office/PasswordTool.vue'
import JsonTool from '@/components/office/JsonTool.vue'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const featureInfo = computed(
  () => OFFICE_FEATURES.find((item) => item.key === props.feature) ?? OFFICE_FEATURES[0],
)

const qrReaderRef = ref<InstanceType<typeof QrReader> | null>(null)
const barcodeReaderRef = ref<InstanceType<typeof BarcodeReader> | null>(null)
const invoiceRef = ref<InstanceType<typeof InvoiceTool> | null>(null)
const textToolRef = ref<InstanceType<typeof OfficeTextTool> | null>(null)
const ocrRef = ref<InstanceType<typeof OcrTool> | null>(null)
const archiveRef = ref<InstanceType<typeof ArchiveTool> | null>(null)
const markdownRef = ref<InstanceType<typeof MarkdownTool> | null>(null)
const jsonRef = ref<InstanceType<typeof JsonTool> | null>(null)

async function addFiles(files: File[]) {
  switch (props.feature) {
    case 'qrParse':
      await qrReaderRef.value?.addFiles(files)
      break
    case 'barcodeParse':
      await barcodeReaderRef.value?.addFiles(files)
      break
    case 'invoice':
      await invoiceRef.value?.addFiles(files)
      break
    case 'imageOcr':
    case 'multiLangOcr':
      await ocrRef.value?.addFiles(files)
      break
    case 'unzip':
    case 'zip':
      await archiveRef.value?.addFiles(files)
      break
    case 'markdownEditor':
      await markdownRef.value?.addFiles(files)
      break
    case 'jsonEditor':
      await jsonRef.value?.addFiles(files)
      break
    case 'textDiff':
    case 'wordCount':
    case 'caseConvert':
    case 'textDedupe':
      await textToolRef.value?.addFiles(files)
      break
    default:
      break
  }
}

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center gap-2.5">
      <span
        class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
      >
        <component :is="featureInfo.icon" :size="18" />
      </span>
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {{ t(featureInfo.labelKey) }}
      </h2>
    </div>

    <QrGenerator v-if="feature === 'qrGenerate'" />
    <QrReader v-else-if="feature === 'qrParse'" ref="qrReaderRef" />
    <BarcodeGenerator v-else-if="feature === 'barcodeGenerate'" />
    <BarcodeReader v-else-if="feature === 'barcodeParse'" ref="barcodeReaderRef" />
    <InvoiceTool v-else-if="feature === 'invoice'" ref="invoiceRef" />
    <OfficeTextTool
      v-else-if="
        feature === 'textDiff' ||
        feature === 'wordCount' ||
        feature === 'caseConvert' ||
        feature === 'textDedupe'
      "
      ref="textToolRef"
      :feature="feature"
    />
    <OcrTool
      v-else-if="feature === 'imageOcr' || feature === 'multiLangOcr'"
      ref="ocrRef"
      :feature="feature"
    />
    <TextToImageTool v-else-if="feature === 'textToImage'" />
    <MarkdownTool v-else-if="feature === 'markdownEditor'" ref="markdownRef" />
    <ArchiveTool
      v-else-if="feature === 'unzip' || feature === 'zip'"
      ref="archiveRef"
      :feature="feature"
    />
    <PasswordTool v-else-if="feature === 'password'" />
    <JsonTool v-else-if="feature === 'jsonEditor'" ref="jsonRef" />
  </div>
</template>
