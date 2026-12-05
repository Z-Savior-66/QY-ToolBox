import { ref } from 'vue'

export type Locale = 'zh' | 'en'

const STORAGE_KEY = 'qingyan-toolbox:locale'

/** 中文文案（键即类型来源） */
const zh = {
  subtitle: '本地离线 · 隐私安全 — 所有图片处理均在本地处理，不上传服务器',
  footer: '清砚工具箱 · 本地处理 · 不上传 · 无水印',

  'nav.title': '导航栏',
  'nav.image': '图片处理',
  'nav.watermark': '图片水印',
  'nav.color': '图片调色',
  'nav.preset': '常用尺寸',
  'nav.grid': '九宫格切图',
  'nav.cutout': '本地抠图',
  'nav.stitch': '图片拼接',
  'nav.gif': 'GIF 合并',
  'nav.restore': '图片修复',
  'nav.audio': '音频处理',
  'nav.soon': '即将上线',
  'nav.collapse': '收起侧边栏',
  'nav.expand': '展开侧边栏',

  'theme.dark': '切换到深色模式',
  'theme.light': '切换到浅色模式',
  'lang.switch': '切换语言',

  'drag.hint': '松开鼠标，导入图片',
  backToTop: '返回顶部',
  empty: '把图片拖到上方区域，或点击选择文件开始。',

  'dropzone.drag': '拖拽图片导入，或',
  'dropzone.click': '点击选择',
  'dropzone.hint': '支持 JPG / PNG / WebP / GIF / BMP / AVIF / HEIC，可多选',

  'settings.title': '处理参数',
  'settings.note': '注：导出图片自动清除 EXIF 隐私信息',
  'settings.format': '输出格式',
  'settings.keepFormat': '保持原格式',
  'settings.quality': '压缩质量',
  'settings.rotate': '旋转',
  'settings.size': '尺寸',
  'settings.original': '保持原尺寸',
  'settings.percent': '按比例缩放',
  'settings.maxSide': '最长边限制',
  'settings.dimensions': '指定宽高',
  'settings.width': '指定宽度',
  'settings.height': '指定高度',
  'settings.scale': '缩放比例',
  'settings.targetWidth': '目标宽度',
  'settings.targetHeight': '目标高度',
  'settings.maxSideLabel': '最长边',
  'settings.lockAspect': '锁定宽高比',
  'settings.icoSizes': '图标尺寸',
  'settings.icoFull': '全尺寸',
  'settings.icoFullTitle': '生成完整多尺寸 ICO',
  'settings.losslessPng': 'PNG 为无损格式',
  'settings.losslessBmp': 'BMP 为无损格式',
  'settings.losslessTiff': 'TIFF 为无损格式',
  'settings.losslessGif': 'GIF 为 256 色调色板格式',

  'toolbar.total': '共 {n} 张',
  'toolbar.done': '已完成 {n}',
  'toolbar.pending': '待处理 {n}',
  'toolbar.error': '失败 {n}',
  'toolbar.clear': '清空',
  'toolbar.download': '下载',
  'toolbar.start': '开始处理',
  'toolbar.processing': '处理中…',
  'toolbar.reprocess': '重新处理全部',
  'toolbar.cancel': '取消',
  'toolbar.zipping': '打包中…',

  'task.pending': '待处理',
  'task.processing': '处理中…',
  'task.done': '已完成',
  'task.error': '失败',
  'task.converting': '转换中',
  'task.download': '下载 {format}',
  'task.retry': '重试',
  'task.reprocess': '重新处理',
  'task.delete': '删除',
  'task.previewResult': '预览处理后图片',
  'task.previewOriginal': '预览原图',
  'task.previewLabel': '预览 {name}',
  'task.errorDecode': '图片解码失败，可能文件已损坏',
  'task.errorHeic': 'HEIC 转换失败，可能文件已损坏',
  'task.errorProcess': '处理失败',

  'stage.decoding': '解码中',
  'stage.preparing': '准备中',
  'stage.drawing': '绘制中',
  'stage.resizing': '缩放中',
  'stage.exporting': '导出中',
  'stage.done': '完成',

  'preview.dialog': '图片预览',
  'preview.close': '关闭预览',
  'preview.before': '原图',
  'preview.after': '处理后',
  'preview.hint': '拖动分界线对比',
  'preview.open': '点击放大',
  'preview.zoomIn': '放大',
  'preview.zoomOut': '缩小',
  'preview.rotate': '旋转',

  'stage.watermark': '添加水印',
  'stage.adjusting': '调色中',
  'stage.splitting': '切图中',
  'stage.cutout': '抠图中',
  'stage.restoring': '修复中',

  'watermark.title': '水印设置',
  'watermark.enable': '启用水印',
  'watermark.typeText': '文字',
  'watermark.typeImage': '图片',
  'watermark.textLabel': '水印文字',
  'watermark.textPlaceholder': '输入水印文字',
  'watermark.color': '颜色',
  'watermark.hue': '色相',
  'watermark.eyedropper': '取色器',
  'watermark.imageLabel': '水印图片',
  'watermark.chooseImage': '选择图片',
  'watermark.removeImage': '移除',
  'watermark.size': '大小',
  'watermark.opacity': '不透明度',
  'watermark.rotation': '旋转',
  'watermark.position': '位置',
  'watermark.irregular': '随机',
  'watermark.irregularTitle': '随机水印：位置、旋转与颜色均随机，忽略位置选择',
  'watermark.noImage': '请先上传水印图片',
  'watermark.previewTitle': '水印预览',
  'watermark.previewEmpty': '添加图片后在此预览水印效果',
  'pos.top-left': '左上',
  'pos.top-center-left': '上中偏左',
  'pos.top-center-right': '上中偏右',
  'pos.top-right': '右上',
  'pos.middle-left': '左中',
  'pos.middle-center-left': '中间偏左',
  'pos.middle-center-right': '中间偏右',
  'pos.middle-right': '右中',
  'pos.bottom-left': '左下',
  'pos.bottom-center-left': '下中偏左',
  'pos.bottom-center-right': '下中偏右',
  'pos.bottom-right': '右下',

  'color.title': '调色参数',
  'color.brightness': '亮度',
  'color.contrast': '对比度',
  'color.saturation': '饱和度',
  'color.vibrance': '鲜艳度',
  'color.exposure': '曝光',
  'color.advanced': '进阶',
  'color.hue': '色调',
  'color.noise': '噪点',
  'color.balance': '色彩范围',
  'color.sepia': '棕褐色',
  'color.sharpen': '锐化',
  'color.blur': '模糊',
  'color.reset': '重置',
  'color.previewTitle': '调色预览',
  'color.previewEmpty': '添加图片后在此预览调色效果',

  'preset.title': '常用尺寸',
  'preset.fit': '适配方式',
  'preset.cover': '裁剪填充',
  'preset.contain': '完整显示',
  'preset.coverTitle': '铺满目标尺寸，超出部分居中裁剪',
  'preset.containTitle': '完整保留画面，空白处填充白色',
  'preset.output': '输出尺寸',
  'preset.moments': '朋友圈',
  'preset.xiaohongshu': '小红书',
  'preset.weibo': '微博',
  'preset.douyin': '抖音',
  'preset.article-cover': '公众号封面',
  'preset.avatar': '头像',
  'preset.previewTitle': '尺寸预览',
  'preset.previewEmpty': '添加图片后在此预览尺寸效果',

  'grid.title': '九宫格切图',
  'grid.note': '1. 上传图片后自动按 3 × 3 切成 9 张，保持原图分辨率。\n2. 按从左到右、从上到下编号（_1 ~ _9），可单张下载或打包下载。',

  'cutout.title': '本地抠图',
  'cutout.note': '去除与背景色相近的像素，输出透明 PNG',
  'cutout.color': '背景色',
  'cutout.tolerance': '容差',
  'cutout.feather': '边缘平滑',
  'cutout.previewTitle': '抠图预览',
  'cutout.previewEmpty': '添加图片后在此预览抠图效果',

  'stitch.title': '拼接设置',
  'stitch.direction': '拼接方向',
  'stitch.vertical': '垂直拼接',
  'stitch.horizontal': '水平拼接',
  'stitch.gap': '间距',
  'stitch.background': '背景色',
  'stitch.previewTitle': '拼接预览',
  'stitch.previewEmpty': '添加两张以上图片后在此预览拼接效果',
  'stitch.listTitle': '图片顺序',
  'stitch.clear': '清空',
  'stitch.export': '导出拼接图',
  'stitch.exporting': '导出中…',
  'stitch.empty': '还没有图片，拖入或点击选择图片开始拼接。',
  'stitch.moveUp': '上移',
  'stitch.moveDown': '下移',
  'stitch.remove': '移除',
  'stitch.errorDecode': '部分图片解码失败，已跳过',
  'stitch.errorExport': '导出失败，请重试',

  'gif.title': '合并设置',
  'gif.delay': '帧间隔',
  'gif.width': '输出宽度',
  'gif.widthOriginal': '原始尺寸',
  'gif.background': '背景色',
  'gif.previewTitle': '动图预览',
  'gif.previewEmpty': '添加图片后在此预览动图效果',
  'gif.listTitle': '图片顺序',
  'gif.clear': '清空',
  'gif.export': '导出 GIF',
  'gif.exporting': '导出中…',
  'gif.empty': '还没有图片，拖入或点击选择图片开始合并。',
  'gif.moveUp': '上移',
  'gif.moveDown': '下移',
  'gif.remove': '移除',
  'gif.errorDecode': '部分图片解码失败，已跳过',
  'gif.errorExport': '导出失败，请重试',

  'restore.title': '修复参数',
  'restore.auto': '自动修复',
  'restore.reset': '重置',
  'restore.denoise': '降噪',
  'restore.sharpen': '锐化',
  'restore.whiteBalance': '白平衡',
  'restore.brightness': '亮度',
  'restore.contrast': '对比度',
  'restore.saturation': '饱和度',
  'restore.previewTitle': '修复预览',
  'restore.previewEmpty': '添加图片后在此预览修复效果',

  'audio.title': '音频处理',
  'audio.note': '常用音频处理能力预设，功能开发中',
  'audio.soon': '即将上线',
  'audio.format': '格式转换',
  'audio.formatDesc': 'MP3 / WAV / AAC / OGG / FLAC 互转',
  'audio.trim': '音频裁剪',
  'audio.trimDesc': '按时间区间截取音频片段',
  'audio.merge': '音频合并',
  'audio.mergeDesc': '多段音频按顺序拼接',
  'audio.volume': '音量调整',
  'audio.volumeDesc': '统一响度与增益调整',
  'audio.speed': '变速变调',
  'audio.speedDesc': '调整播放速度与音调',
  'audio.denoise': '音频降噪',
  'audio.denoiseDesc': '降低环境噪声与底噪',

  'number.increase': '增加',
  'number.decrease': '减少',

  'toast.skipped': '已跳过 {n} 个不支持的文件：{names}',
  'toast.zipped': '已打包 {n} 张图片',
  'toast.zipError': '打包失败：{msg}',
}

export type MessageKey = keyof typeof zh

const en: Record<MessageKey, string> = {
  subtitle: 'Local & offline · Privacy-safe — all processing happens on your device',
  footer: 'Qingyan Toolbox · Local processing · No upload · No watermark',

  'nav.title': 'Navigation',
  'nav.image': 'Image Tools',
  'nav.watermark': 'Image Watermark',
  'nav.color': 'Color Adjust',
  'nav.preset': 'Size Presets',
  'nav.grid': 'Grid Split',
  'nav.cutout': 'Local Cutout',
  'nav.stitch': 'Image Stitch',
  'nav.gif': 'GIF Merge',
  'nav.restore': 'Photo Restore',
  'nav.audio': 'Audio',
  'nav.soon': 'Soon',
  'nav.collapse': 'Collapse sidebar',
  'nav.expand': 'Expand sidebar',

  'theme.dark': 'Switch to dark mode',
  'theme.light': 'Switch to light mode',
  'lang.switch': 'Switch language',

  'drag.hint': 'Release to import images',
  backToTop: 'Back to top',
  empty: 'Drag images above, or click to choose files.',

  'dropzone.drag': 'Drag images here, or ',
  'dropzone.click': 'click to choose',
  'dropzone.hint': 'Supports JPG / PNG / WebP / GIF / BMP / AVIF / HEIC, multi-select',

  'settings.title': 'Processing Settings',
  'settings.note': 'Note: EXIF metadata is removed automatically on export',
  'settings.format': 'Output format',
  'settings.keepFormat': 'Keep original format',
  'settings.quality': 'Quality',
  'settings.rotate': 'Rotate',
  'settings.size': 'Size',
  'settings.original': 'Keep original',
  'settings.percent': 'Scale by percent',
  'settings.maxSide': 'Limit longest side',
  'settings.dimensions': 'Custom width & height',
  'settings.width': 'Custom width',
  'settings.height': 'Custom height',
  'settings.scale': 'Scale',
  'settings.targetWidth': 'Width',
  'settings.targetHeight': 'Height',
  'settings.maxSideLabel': 'Longest side',
  'settings.lockAspect': 'Lock aspect ratio',
  'settings.icoSizes': 'Icon sizes',
  'settings.icoFull': 'All sizes',
  'settings.icoFullTitle': 'Generate a full multi-size ICO',
  'settings.losslessPng': 'PNG is lossless',
  'settings.losslessBmp': 'BMP is lossless',
  'settings.losslessTiff': 'TIFF is lossless',
  'settings.losslessGif': 'GIF uses a 256-color palette',

  'toolbar.total': '{n} images',
  'toolbar.done': '{n} done',
  'toolbar.pending': '{n} pending',
  'toolbar.error': '{n} failed',
  'toolbar.clear': 'Clear',
  'toolbar.download': 'Download',
  'toolbar.start': 'Start',
  'toolbar.processing': 'Processing…',
  'toolbar.reprocess': 'Reprocess all',
  'toolbar.cancel': 'Cancel',
  'toolbar.zipping': 'Packing…',

  'task.pending': 'Pending',
  'task.processing': 'Processing…',
  'task.done': 'Done',
  'task.error': 'Failed',
  'task.converting': 'Converting',
  'task.download': 'Download {format}',
  'task.retry': 'Retry',
  'task.reprocess': 'Reprocess',
  'task.delete': 'Delete',
  'task.previewResult': 'Preview processed image',
  'task.previewOriginal': 'Preview original',
  'task.previewLabel': 'Preview {name}',
  'task.errorDecode': 'Failed to decode image; the file may be corrupted',
  'task.errorHeic': 'HEIC conversion failed; the file may be corrupted',
  'task.errorProcess': 'Processing failed',

  'stage.decoding': 'Decoding',
  'stage.preparing': 'Preparing',
  'stage.drawing': 'Drawing',
  'stage.resizing': 'Resizing',
  'stage.exporting': 'Exporting',
  'stage.done': 'Done',

  'preview.dialog': 'Image preview',
  'preview.close': 'Close preview',
  'preview.before': 'Original',
  'preview.after': 'Result',
  'preview.hint': 'Drag the divider to compare',
  'preview.open': 'Click to enlarge',
  'preview.zoomIn': 'Zoom in',
  'preview.zoomOut': 'Zoom out',
  'preview.rotate': 'Rotate',

  'stage.watermark': 'Adding watermark',
  'stage.adjusting': 'Adjusting colors',
  'stage.splitting': 'Splitting',
  'stage.cutout': 'Cutting out',
  'stage.restoring': 'Restoring',

  'watermark.title': 'Watermark Settings',
  'watermark.enable': 'Enable watermark',
  'watermark.typeText': 'Text',
  'watermark.typeImage': 'Image',
  'watermark.textLabel': 'Watermark text',
  'watermark.textPlaceholder': 'Enter watermark text',
  'watermark.color': 'Color',
  'watermark.hue': 'Hue',
  'watermark.eyedropper': 'Eyedropper',
  'watermark.imageLabel': 'Watermark image',
  'watermark.chooseImage': 'Choose image',
  'watermark.removeImage': 'Remove',
  'watermark.size': 'Size',
  'watermark.opacity': 'Opacity',
  'watermark.rotation': 'Rotation',
  'watermark.position': 'Position',
  'watermark.irregular': 'Random',
  'watermark.irregularTitle': 'Random watermark: random positions, rotations, and colors, ignoring the position grid',
  'watermark.noImage': 'Upload a watermark image first',
  'watermark.previewTitle': 'Watermark Preview',
  'watermark.previewEmpty': 'Add an image to preview the watermark here',
  'pos.top-left': 'Top left',
  'pos.top-center-left': 'Upper mid-left',
  'pos.top-center-right': 'Upper mid-right',
  'pos.top-right': 'Top right',
  'pos.middle-left': 'Middle left',
  'pos.middle-center-left': 'Center-left',
  'pos.middle-center-right': 'Center-right',
  'pos.middle-right': 'Middle right',
  'pos.bottom-left': 'Bottom left',
  'pos.bottom-center-left': 'Lower mid-left',
  'pos.bottom-center-right': 'Lower mid-right',
  'pos.bottom-right': 'Bottom right',

  'color.title': 'Color Adjustments',
  'color.brightness': 'Brightness',
  'color.contrast': 'Contrast',
  'color.saturation': 'Saturation',
  'color.vibrance': 'Vibrance',
  'color.exposure': 'Exposure',
  'color.advanced': 'Advanced',
  'color.hue': 'Hue',
  'color.noise': 'Noise',
  'color.balance': 'Color Balance',
  'color.sepia': 'Sepia',
  'color.sharpen': 'Sharpen',
  'color.blur': 'Blur',
  'color.reset': 'Reset',
  'color.previewTitle': 'Color Preview',
  'color.previewEmpty': 'Add an image to preview color adjustments here',

  'preset.title': 'Common Sizes',
  'preset.fit': 'Fit',
  'preset.cover': 'Crop to fill',
  'preset.contain': 'Fit with padding',
  'preset.coverTitle': 'Fill the frame and crop the overflow from the center',
  'preset.containTitle': 'Keep the whole image and pad the empty space in white',
  'preset.output': 'Output size',
  'preset.moments': 'Moments',
  'preset.xiaohongshu': 'Xiaohongshu',
  'preset.weibo': 'Weibo',
  'preset.douyin': 'Douyin',
  'preset.article-cover': 'Article cover',
  'preset.avatar': 'Avatar',
  'preset.previewTitle': 'Size Preview',
  'preset.previewEmpty': 'Add an image to preview the size result here',

  'grid.title': 'Grid Split',
  'grid.note': '1. Each image is split into 9 tiles (3 × 3) at the original resolution.\n2. Tiles are numbered _1–_9 from left to right, top to bottom, and can be downloaded individually or as a ZIP.',

  'cutout.title': 'Local Cutout',
  'cutout.note': 'Removes pixels close to the background color and exports a transparent PNG',
  'cutout.color': 'Background color',
  'cutout.tolerance': 'Tolerance',
  'cutout.feather': 'Edge smoothing',
  'cutout.previewTitle': 'Cutout Preview',
  'cutout.previewEmpty': 'Add an image to preview the cutout result here',

  'stitch.title': 'Stitch Settings',
  'stitch.direction': 'Direction',
  'stitch.vertical': 'Vertical',
  'stitch.horizontal': 'Horizontal',
  'stitch.gap': 'Spacing',
  'stitch.background': 'Background',
  'stitch.previewTitle': 'Stitch Preview',
  'stitch.previewEmpty': 'Add two or more images to preview the stitched result',
  'stitch.listTitle': 'Image Order',
  'stitch.clear': 'Clear',
  'stitch.export': 'Export Image',
  'stitch.exporting': 'Exporting…',
  'stitch.empty': 'No images yet. Drag or click to choose images to stitch.',
  'stitch.moveUp': 'Move up',
  'stitch.moveDown': 'Move down',
  'stitch.remove': 'Remove',
  'stitch.errorDecode': 'Some images could not be decoded and were skipped',
  'stitch.errorExport': 'Export failed, please try again',

  'gif.title': 'Merge Settings',
  'gif.delay': 'Frame delay',
  'gif.width': 'Output width',
  'gif.widthOriginal': 'Original size',
  'gif.background': 'Background',
  'gif.previewTitle': 'GIF Preview',
  'gif.previewEmpty': 'Add images to preview the animation here',
  'gif.listTitle': 'Frame Order',
  'gif.clear': 'Clear',
  'gif.export': 'Export GIF',
  'gif.exporting': 'Exporting…',
  'gif.empty': 'No images yet. Drag or click to choose images to merge.',
  'gif.moveUp': 'Move up',
  'gif.moveDown': 'Move down',
  'gif.remove': 'Remove',
  'gif.errorDecode': 'Some images could not be decoded and were skipped',
  'gif.errorExport': 'Export failed, please try again',

  'restore.title': 'Restore Settings',
  'restore.auto': 'Auto restore',
  'restore.reset': 'Reset',
  'restore.denoise': 'Denoise',
  'restore.sharpen': 'Sharpen',
  'restore.whiteBalance': 'White balance',
  'restore.brightness': 'Brightness',
  'restore.contrast': 'Contrast',
  'restore.saturation': 'Saturation',
  'restore.previewTitle': 'Restore Preview',
  'restore.previewEmpty': 'Add an image to preview the restored result here',

  'audio.title': 'Audio Processing',
  'audio.note': 'Preset list of common audio tools — features are under development',
  'audio.soon': 'Soon',
  'audio.format': 'Format conversion',
  'audio.formatDesc': 'Convert between MP3 / WAV / AAC / OGG / FLAC',
  'audio.trim': 'Audio trim',
  'audio.trimDesc': 'Cut a segment by time range',
  'audio.merge': 'Audio merge',
  'audio.mergeDesc': 'Join multiple audio clips in order',
  'audio.volume': 'Volume',
  'audio.volumeDesc': 'Normalize loudness and adjust gain',
  'audio.speed': 'Speed & pitch',
  'audio.speedDesc': 'Change playback speed and pitch',
  'audio.denoise': 'Noise reduction',
  'audio.denoiseDesc': 'Reduce background and ambient noise',

  'number.increase': 'Increase',
  'number.decrease': 'Decrease',

  'toast.skipped': 'Skipped {n} unsupported file(s): {names}',
  'toast.zipped': 'Packed {n} images',
  'toast.zipError': 'Packing failed: {msg}',
}

const messages: Record<Locale, Record<MessageKey, string>> = { zh, en }

/** 初始语言：优先上次选择，默认中文 */
function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    // 存储不可用时忽略
  }
  return 'zh'
}

const locale = ref<Locale>(getInitialLocale())

function applyLangAttr(value: Locale) {
  document.documentElement.lang = value === 'zh' ? 'zh-CN' : 'en'
}
applyLangAttr(locale.value)

export function useI18n() {
  /** 取当前语言文案，支持 {param} 插值 */
  function t(key: MessageKey | string, params?: Record<string, string | number>): string {
    const dict = messages[locale.value]
    let text = (dict as Record<string, string>)[key] ?? key
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.split(`{${k}}`).join(String(v))
      }
    }
    return text
  }

  /** 切换语言：使用 View Transition 交叉淡化 */
  function setLocale(next: Locale) {
    if (next === locale.value) return
    const apply = () => {
      locale.value = next
      applyLangAttr(next)
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // 存储不可用时忽略
      }
    }
    const startViewTransition = (
      document as Document & {
        startViewTransition?: (cb: () => void) => unknown
      }
    ).startViewTransition?.bind(document)
    if (startViewTransition) {
      startViewTransition(apply)
    } else {
      apply()
    }
  }

  function toggleLocale() {
    setLocale(locale.value === 'zh' ? 'en' : 'zh')
  }

  return { locale, t, setLocale, toggleLocale }
}
