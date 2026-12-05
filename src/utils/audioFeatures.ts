import { AudioLines, Combine, Gauge, Scissors, Volume2, Waves } from 'lucide-vue-next'
import type { Component } from 'vue'

/** 常用音频处理预设 */
export interface AudioFeature {
  key: string
  labelKey: string
  descKey: string
  icon: Component
}

export const AUDIO_FEATURES: AudioFeature[] = [
  { key: 'format', labelKey: 'audio.format', descKey: 'audio.formatDesc', icon: AudioLines },
  { key: 'trim', labelKey: 'audio.trim', descKey: 'audio.trimDesc', icon: Scissors },
  { key: 'merge', labelKey: 'audio.merge', descKey: 'audio.mergeDesc', icon: Combine },
  { key: 'volume', labelKey: 'audio.volume', descKey: 'audio.volumeDesc', icon: Volume2 },
  { key: 'speed', labelKey: 'audio.speed', descKey: 'audio.speedDesc', icon: Gauge },
  { key: 'denoise', labelKey: 'audio.denoise', descKey: 'audio.denoiseDesc', icon: Waves },
]
