<script setup lang="ts">
import { computed, ref } from 'vue'
import { OFFICE_FEATURES } from '@/utils/officeFeatures'
import { useI18n } from '@/composables/useI18n'
import FeatureHeader from '@/components/FeatureHeader.vue'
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
import ArchiveExtraTool from '@/components/office/ArchiveExtraTool.vue'
import ScreenRecordTool from '@/components/office/ScreenRecordTool.vue'
import PasswordTool from '@/components/office/PasswordTool.vue'
import JsonTool from '@/components/office/JsonTool.vue'
import ZhConvertTool from '@/components/office/ZhConvertTool.vue'
import PinyinTool from '@/components/office/PinyinTool.vue'
import MockDataTool from '@/components/office/MockDataTool.vue'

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
const archiveExtraRef = ref<InstanceType<typeof ArchiveExtraTool> | null>(null)
const markdownRef = ref<InstanceType<typeof MarkdownTool> | null>(null)
const jsonRef = ref<InstanceType<typeof JsonTool> | null>(null)
const zhConvertRef = ref<InstanceType<typeof ZhConvertTool> | null>(null)
const pinyinRef = ref<InstanceType<typeof PinyinTool> | null>(null)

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
    case 'gzip':
    case 'tar':
      archiveExtraRef.value?.addFiles(files)
      break
    case 'markdownEditor':
      await markdownRef.value?.addFiles(files)
      break
    case 'jsonEditor':
      await jsonRef.value?.addFiles(files)
      break
    case 'zhConvert':
      await zhConvertRef.value?.addFiles(files)
      break
    case 'pinyin':
      await pinyinRef.value?.addFiles(files)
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
    <FeatureHeader :icon="featureInfo.icon" :title="t(featureInfo.labelKey)" />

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
    <ArchiveExtraTool
      v-else-if="feature === 'gzip' || feature === 'tar'"
      ref="archiveExtraRef"
      :feature="feature"
    />
    <ScreenRecordTool v-else-if="feature === 'screenRecord'" />
    <PasswordTool v-else-if="feature === 'password'" />
    <JsonTool v-else-if="feature === 'jsonEditor'" ref="jsonRef" />
    <ZhConvertTool v-else-if="feature === 'zhConvert'" ref="zhConvertRef" />
    <PinyinTool v-else-if="feature === 'pinyin'" ref="pinyinRef" />
    <MockDataTool v-else-if="feature === 'mockData'" />
  </div>
</template>
