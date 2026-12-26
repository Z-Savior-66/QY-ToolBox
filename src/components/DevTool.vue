<script setup lang="ts">
import { computed, ref } from 'vue'
import JwtTool from '@/components/dev/JwtTool.vue'
import JsonToCodeTool from '@/components/dev/JsonToCodeTool.vue'
import RegexTool from '@/components/dev/RegexTool.vue'
import UuidTool from '@/components/dev/UuidTool.vue'
import HmacTool from '@/components/dev/HmacTool.vue'
import StructuredConvertTool from '@/components/dev/StructuredConvertTool.vue'
import SqlFormatTool from '@/components/dev/SqlFormatTool.vue'
import CronTool from '@/components/dev/CronTool.vue'
import ColorTool from '@/components/dev/ColorTool.vue'
import ColorContrastTool from '@/components/dev/ColorContrastTool.vue'
import UrlTool from '@/components/dev/UrlTool.vue'
import CurlTool from '@/components/dev/CurlTool.vue'
import HttpRefTool from '@/components/dev/HttpRefTool.vue'
import ImageBase64Tool from '@/components/dev/ImageBase64Tool.vue'
import JsonDiffTool from '@/components/dev/JsonDiffTool.vue'
import JsonPathTool from '@/components/dev/JsonPathTool.vue'
import MermaidTool from '@/components/dev/MermaidTool.vue'
import type { StructuredFeature } from '@/utils/devTools'

const props = defineProps<{ feature: string }>()

const structuredFeature = computed(() => props.feature as StructuredFeature)
const imageBase64Ref = ref<InstanceType<typeof ImageBase64Tool> | null>(null)

async function addFiles(files: File[]) {
  if (props.feature === 'imageBase64') await imageBase64Ref.value?.addFiles(files)
}

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <JwtTool v-if="feature === 'jwt'" />
    <JsonToCodeTool v-else-if="feature === 'jsonToCode'" />
    <RegexTool v-else-if="feature === 'regex'" />
    <UuidTool v-else-if="feature === 'uuid'" />
    <HmacTool v-else-if="feature === 'hmac'" />
    <StructuredConvertTool
      v-else-if="feature === 'yamlJson' || feature === 'xmlJson' || feature === 'tomlJson'"
      :feature="structuredFeature"
    />
    <SqlFormatTool v-else-if="feature === 'sqlFormat'" />
    <CronTool v-else-if="feature === 'cron'" />
    <ColorTool v-else-if="feature === 'color'" />
    <ColorContrastTool v-else-if="feature === 'colorContrast'" />
    <UrlTool v-else-if="feature === 'urlParse'" />
    <CurlTool v-else-if="feature === 'curl'" />
    <HttpRefTool v-else-if="feature === 'httpRef'" />
    <ImageBase64Tool v-else-if="feature === 'imageBase64'" ref="imageBase64Ref" />
    <JsonDiffTool v-else-if="feature === 'jsonDiff'" />
    <JsonPathTool v-else-if="feature === 'jsonPath'" />
    <MermaidTool v-else-if="feature === 'mermaid'" />
  </div>
</template>
