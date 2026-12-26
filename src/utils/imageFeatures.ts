import {
  Combine,
  Crop,
  Eraser,
  FileImage,
  Film,
  Frame,
  Grid3x3,
  IdCard,
  Images,
  Palette,
  Ratio,
  ScanLine,
  Scissors,
  ShieldAlert,
  Sparkles,
  Stamp,
  Wand2,
  ZoomIn,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface ImageFeature {
  key: string
  labelKey: string
  icon: Component
  available?: boolean
}

/** 图片处理工具列表，顺序即侧边栏顺序 */
export const IMAGE_FEATURES: ImageFeature[] = [
  { key: 'image', labelKey: 'nav.image', icon: Images },
  { key: 'watermark', labelKey: 'nav.watermark', icon: Stamp },
  { key: 'color', labelKey: 'nav.color', icon: Palette },
  { key: 'preset', labelKey: 'nav.preset', icon: Ratio },
  { key: 'cutout', labelKey: 'nav.cutout', icon: Wand2 },
  { key: 'aiCutout', labelKey: 'nav.aiCutout', icon: ScanLine },
  { key: 'idPhoto', labelKey: 'nav.idPhoto', icon: IdCard },
  { key: 'stitch', labelKey: 'nav.stitch', icon: Combine },
  { key: 'restore', labelKey: 'nav.restore', icon: Sparkles },
  { key: 'aiUpscale', labelKey: 'nav.aiUpscale', icon: ZoomIn },
  { key: 'imageCrop', labelKey: 'nav.imageCrop', icon: Frame },
  { key: 'imagePrivacy', labelKey: 'nav.imagePrivacy', icon: ShieldAlert },
  { key: 'gif', labelKey: 'nav.gif', icon: Film },
  { key: 'gifCrop', labelKey: 'nav.gifCrop', icon: Crop },
  { key: 'svgToPng', labelKey: 'nav.svgToPng', icon: FileImage },
  { key: 'grid', labelKey: 'nav.grid', icon: Grid3x3 },
  { key: 'inpaint', labelKey: 'nav.inpaint', icon: Eraser },
  { key: 'longSplit', labelKey: 'nav.longSplit', icon: Scissors },
]
