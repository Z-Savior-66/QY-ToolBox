<script setup lang="ts">
import { computed } from 'vue'
import { UNIT_FEATURES } from '@/utils/unitFeatures'
import { useI18n } from '@/composables/useI18n'
import FeatureHeader from '@/components/FeatureHeader.vue'
import UnitTool from '@/components/unit/UnitTool.vue'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const featureInfo = computed(
  () => UNIT_FEATURES.find((item) => item.key === props.feature) ?? UNIT_FEATURES[0],
)
</script>

<template>
  <div class="space-y-5">
    <FeatureHeader :icon="featureInfo.icon" :title="t(featureInfo.labelKey)" />
    <UnitTool :feature="feature" />
  </div>
</template>
