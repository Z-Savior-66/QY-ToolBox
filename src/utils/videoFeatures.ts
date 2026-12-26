import {
  AudioLines,
  Camera,
  Captions,
  Clapperboard,
  Combine,
  Eraser,
  FileVideo,
  Film,
  Gauge,
  Merge,
  Minimize2,
  Music,
  Scaling,
  Scissors,
  Stamp,
  Subtitles,
  VolumeX,
  Zap,
} from 'lucide-vue-next'
import type { Component } from 'vue'

/** 常用视频处理工具 */
export interface VideoFeature {
  key: string
  labelKey: string
  icon: Component
  available?: boolean
}

export const VIDEO_FEATURES: VideoFeature[] = [
  { key: 'format', labelKey: 'video.format', icon: FileVideo },
  { key: 'compress', labelKey: 'video.compress', icon: Minimize2 },
  { key: 'trim', labelKey: 'video.trim', icon: Scissors },
  { key: 'losslessTrim', labelKey: 'video.losslessTrim', icon: Zap },
  { key: 'losslessMerge', labelKey: 'video.losslessMerge', icon: Merge },
  { key: 'extractAudio', labelKey: 'video.extractAudio', icon: AudioLines },
  { key: 'addAudio', labelKey: 'video.addAudio', icon: Music },
  { key: 'merge', labelKey: 'video.merge', icon: Combine },
  { key: 'resize', labelKey: 'video.resize', icon: Scaling },
  { key: 'watermark', labelKey: 'video.watermark', icon: Stamp },
  { key: 'removeWatermark', labelKey: 'video.removeWatermark', icon: Eraser },
  { key: 'frames', labelKey: 'video.frames', icon: Camera },
  { key: 'mute', labelKey: 'video.mute', icon: VolumeX },
  { key: 'speed', labelKey: 'video.speed', icon: Gauge },
  { key: 'toGif', labelKey: 'video.toGif', icon: Film },
  { key: 'gifToVideo', labelKey: 'video.gifToVideo', icon: Clapperboard },
  { key: 'subtitle', labelKey: 'video.subtitle', icon: Captions },
  { key: 'subtitleEditor', labelKey: 'video.subtitleEditor', icon: Subtitles },
]
