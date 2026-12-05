import {
  AudioLines,
  Combine,
  FileVideo,
  Film,
  Minimize2,
  Scaling,
  Scissors,
  Stamp,
} from 'lucide-vue-next'
import type { Component } from 'vue'

/** 常用视频处理预设（当前为占位，后续逐个实现） */
export interface VideoFeature {
  key: string
  labelKey: string
  icon: Component
}

export const VIDEO_FEATURES: VideoFeature[] = [
  { key: 'format', labelKey: 'video.format', icon: FileVideo },
  { key: 'compress', labelKey: 'video.compress', icon: Minimize2 },
  { key: 'trim', labelKey: 'video.trim', icon: Scissors },
  { key: 'extractAudio', labelKey: 'video.extractAudio', icon: AudioLines },
  { key: 'merge', labelKey: 'video.merge', icon: Combine },
  { key: 'resize', labelKey: 'video.resize', icon: Scaling },
  { key: 'watermark', labelKey: 'video.watermark', icon: Stamp },
  { key: 'toGif', labelKey: 'video.toGif', icon: Film },
]
