<script setup lang="ts">
import { computed } from 'vue'
import JwtTool from '@/components/dev/JwtTool.vue'
import RegexTool from '@/components/dev/RegexTool.vue'
import UuidTool from '@/components/dev/UuidTool.vue'
import HmacTool from '@/components/dev/HmacTool.vue'
import StructuredConvertTool from '@/components/dev/StructuredConvertTool.vue'
import SqlFormatTool from '@/components/dev/SqlFormatTool.vue'
import CronTool from '@/components/dev/CronTool.vue'
import ColorTool from '@/components/dev/ColorTool.vue'
import UrlTool from '@/components/dev/UrlTool.vue'
import type { StructuredFeature } from '@/utils/devTools'

const props = defineProps<{ feature: string }>()

const structuredFeature = computed(() => props.feature as StructuredFeature)
</script>

<template>
  <div class="space-y-5">
    <JwtTool v-if="feature === 'jwt'" />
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
    <UrlTool v-else-if="feature === 'urlParse'" />
  </div>
</template>
