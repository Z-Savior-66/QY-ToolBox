import {
  AudioLines,
  AudioWaveform,
  Captions,
  Combine,
  Gauge,
  Minimize2,
  RotateCcw,
  Scissors,
  Tags,
  Volume2,
  Waves,
} from 'lucide-vue-next'
import type { Component } from 'vue'

/** 常用音频处理预设 */
export interface AudioFeature {
  key: string
  labelKey: string
  descKey: string
  icon: Component
  available?: boolean
}

export const AUDIO_FEATURES: AudioFeature[] = [
  { key: 'format', labelKey: 'audio.format', descKey: 'audio.formatDesc', icon: AudioLines },
  { key: 'trim', labelKey: 'audio.trim', descKey: 'audio.trimDesc', icon: Scissors },
  { key: 'merge', labelKey: 'audio.merge', descKey: 'audio.mergeDesc', icon: Combine },
  { key: 'volume', labelKey: 'audio.volume', descKey: 'audio.volumeDesc', icon: Volume2 },
  { key: 'speed', labelKey: 'audio.speed', descKey: 'audio.speedDesc', icon: Gauge },
  { key: 'denoise', labelKey: 'audio.denoise', descKey: 'audio.denoiseDesc', icon: Waves },
  { key: 'reverse', labelKey: 'audio.reverse', descKey: 'audio.reverseDesc', icon: RotateCcw },
  { key: 'compress', labelKey: 'audio.compress', descKey: 'audio.compressDesc', icon: Minimize2 },
  { key: 'loudness', labelKey: 'audio.loudness', descKey: 'audio.loudnessDesc', icon: AudioWaveform },
  { key: 'tags', labelKey: 'audio.tags', descKey: 'audio.tagsDesc', icon: Tags },
  { key: 'transcribe', labelKey: 'audio.transcribe', descKey: 'audio.transcribeDesc', icon: Captions },
]
