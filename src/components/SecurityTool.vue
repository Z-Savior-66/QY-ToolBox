<script setup lang="ts">
import { computed, ref } from 'vue'
import { SECURITY_FEATURES } from '@/utils/securityFeatures'
import { useI18n } from '@/composables/useI18n'
import FeatureHeader from '@/components/FeatureHeader.vue'
import HashTool from '@/components/security/HashTool.vue'
import Base64Tool from '@/components/security/Base64Tool.vue'
import UrlCodecTool from '@/components/security/UrlCodecTool.vue'
import Utf8CodecTool from '@/components/security/Utf8CodecTool.vue'
import AesTool from '@/components/security/AesTool.vue'
import TextEncodingTool from '@/components/security/TextEncodingTool.vue'
import RsaTool from '@/components/security/RsaTool.vue'
import UnicodeEscapeTool from '@/components/security/UnicodeEscapeTool.vue'
import HtmlEntityTool from '@/components/security/HtmlEntityTool.vue'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const HASH_KEYS = new Set(['md5', 'sha1', 'sha256', 'sha512', 'sha3', 'blake3', 'md2'])

const featureInfo = computed(
  () => SECURITY_FEATURES.find((item) => item.key === props.feature) ?? SECURITY_FEATURES[0],
)

const isHash = computed(() => HASH_KEYS.has(props.feature))
const isBase64 = computed(() => props.feature === 'base64' || props.feature === 'base64Decode')

const hashRef = ref<InstanceType<typeof HashTool> | null>(null)
const base64Ref = ref<InstanceType<typeof Base64Tool> | null>(null)

async function addFiles(files: File[]) {
  if (isHash.value) await hashRef.value?.addFiles(files)
  else if (isBase64.value) await base64Ref.value?.addFiles(files)
}

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <FeatureHeader :icon="featureInfo.icon" :title="t(featureInfo.labelKey)" />

    <HashTool v-if="isHash" ref="hashRef" :feature="feature" />
    <Base64Tool v-else-if="isBase64" ref="base64Ref" :feature="feature" />
    <UrlCodecTool v-else-if="feature === 'url' || feature === 'urlDecode'" :feature="feature" />
    <Utf8CodecTool
      v-else-if="feature === 'utf8Encode' || feature === 'utf8Decode'"
      :feature="feature"
    />
    <AesTool v-else-if="feature === 'aes'" />
    <TextEncodingTool v-else-if="feature === 'textEncoding'" />
    <RsaTool v-else-if="feature === 'rsa'" />
    <UnicodeEscapeTool v-else-if="feature === 'unicode'" />
    <HtmlEntityTool v-else-if="feature === 'htmlEntity'" />
  </div>
</template>
