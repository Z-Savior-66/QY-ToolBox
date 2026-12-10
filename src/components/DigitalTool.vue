<script setup lang="ts">
import { computed, ref } from 'vue'
import { DIGITAL_FEATURES } from '@/utils/digitalFeatures'
import { useI18n } from '@/composables/useI18n'
import FeatureHeader from '@/components/FeatureHeader.vue'
import TimestampTool from '@/components/digital/TimestampTool.vue'
import TimezoneTool from '@/components/digital/TimezoneTool.vue'
import CalculatorTool from '@/components/digital/CalculatorTool.vue'
import TimerTool from '@/components/digital/TimerTool.vue'
import RadixTool from '@/components/digital/RadixTool.vue'
import RandomTool from '@/components/digital/RandomTool.vue'
import DateCalcTool from '@/components/digital/DateCalcTool.vue'
import PercentTool from '@/components/digital/PercentTool.vue'
import RmbUpperTool from '@/components/digital/RmbUpperTool.vue'
import TextRadixTool from '@/components/digital/TextRadixTool.vue'

const props = defineProps<{ feature: string }>()
const { t } = useI18n()

const featureInfo = computed(
  () => DIGITAL_FEATURES.find((item) => item.key === props.feature) ?? DIGITAL_FEATURES[0],
)

const textRadixRef = ref<InstanceType<typeof TextRadixTool> | null>(null)

async function addFiles(files: File[]) {
  if (props.feature === 'radixToText' || props.feature === 'textToRadix') {
    await textRadixRef.value?.addFiles(files)
  }
}

defineExpose({ addFiles })
</script>

<template>
  <div class="space-y-5">
    <FeatureHeader :icon="featureInfo.icon" :title="t(featureInfo.labelKey)" />

    <TimestampTool v-if="feature === 'timestamp'" />
    <TimezoneTool v-else-if="feature === 'timezone'" />
    <CalculatorTool v-else-if="feature === 'calculator'" />
    <TimerTool v-else-if="feature === 'timer'" />
    <RadixTool v-else-if="feature === 'radix'" />
    <RandomTool v-else-if="feature === 'random'" />
    <DateCalcTool v-else-if="feature === 'dateCalc'" />
    <PercentTool v-else-if="feature === 'percent'" />
    <RmbUpperTool v-else-if="feature === 'rmbUpper'" />
    <TextRadixTool
      v-else-if="feature === 'radixToText' || feature === 'textToRadix'"
      ref="textRadixRef"
      :feature="feature"
    />
  </div>
</template>
