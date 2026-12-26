<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { saveAs } from 'file-saver'
import { ChevronDown, ChevronUp, Download, LoaderCircle, Play, Trash2 } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import RegionSelector, { type Region } from '@/components/RegionSelector.vue'
import VideoDropZone from '@/components/VideoDropZone.vue'
import SelectField from '@/components/SelectField.vue'
import ColorPickerField from '@/components/ColorPickerField.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { drawWatermark } from '@/utils/image'
import { decodeAudioFile, formatAudioTime } from '@/utils/audio'
import {
  AUDIO_FORMAT_META,
  convertAudio,
  isLossyFormat,
  type AudioOutputFormat,
} from '@/utils/audioConvert'
import { formatBytes, getBaseName } from '@/utils/format'
import {
  addAudioToVideo,
  changeVideoSpeed,
  convertVideo,
  inferVideoFormat,
  mergeVideos,
  probeVideo,
  processVideoFrames,
  removeVideoAudio,
  videoToGif,
  VIDEO_FORMAT_META,
  type VideoCodec,
  type VideoFit,
  type VideoInfo,
  type VideoOutputFormat,
  type VideoQuality,
} from '@/utils/video'
import { createRegionEffect, type RegionEffectMode } from '@/utils/videoEffects'
import type { WatermarkPosition } from '@/types'
import { selectAllOnFocus } from '@/utils/office/common'
const props = defineProps<{
  feature: string
}>()

const { t } = useI18n()

interface MergeItem {
  id: string
  file: File
  url: string
  info: VideoInfo
}

type Resolution = 'original' | '1080' | '720' | '480'

const file = ref<File | null>(null)
const videoUrl = ref<string | null>(null)
const info = ref<VideoInfo | null>(null)
const items = ref<MergeItem[]>([])
const errorText = ref('')
const isProcessing = ref(false)
const progress = ref(0)
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)
const resultKind = ref<'video' | 'image' | 'audio' | 'file'>('file')
const videoEl = ref<HTMLVideoElement | null>(null)
const previewWrap = ref<HTMLElement | null>(null)
const previewWidth = ref(560)
const previewTime = ref(0)
const audioFile = ref<File | null>(null)
const audioDuration = ref(0)
const audioError = ref('')
const region = ref<Region>({ x: 0.35, y: 0.42, width: 0.3, height: 0.16 })
const effectMode = ref<RegionEffectMode>('blur')
const effectStrength = ref(12)
let resizeObserver: ResizeObserver | null = null
let previewRaf = 0
let mergeId = 1

const settings = reactive({
  format: 'mp4' as VideoOutputFormat,
  codec: 'avc' as VideoCodec,
  quality: 'medium' as VideoQuality,
  resolution: 'original' as Resolution,
  keepAudio: true,
  audioBitrate: 192,
  start: 0,
  end: 0,
  width: 0,
  height: 0,
  lockAspect: true,
  fit: 'contain' as VideoFit,
  audioFormat: 'mp3' as AudioOutputFormat,
  text: '清砚工具箱',
  sizePercent: 2,
  opacity: 10,
  color: '#ffffff',
  position: 'center' as WatermarkPosition,
  watermarkRandom: false,
  watermarkSpeed: 0.1,
  rotation: -45,
  fps: 10,
  gifWidth: 480,
  loop: true,
  mixOriginal: false,
  originalVolume: 100,
  addedVolume: 50,
  audioStart: 0,
  loopAudio: false,
  addedAudioBitrate: 192,
  speed: 2,
})

const FEATURE_TITLES: Record<string, string> = {
  format: 'video.format',
  compress: 'video.compress',
  trim: 'video.trim',
  extractAudio: 'video.extractAudio',
  merge: 'video.merge',
  resize: 'video.resize',
  watermark: 'video.watermark',
  removeWatermark: 'video.removeWatermark',
  addAudio: 'video.addAudio',
  toGif: 'video.toGif',
  mute: 'video.mute',
  speed: 'video.speed',
}

const title = computed(() => t(FEATURE_TITLES[props.feature] ?? 'video.format'))
const isMerge = computed(() => props.feature === 'merge')
const isTrim = computed(() => props.feature === 'trim')
const isExtract = computed(() => props.feature === 'extractAudio')
const isResize = computed(() => props.feature === 'resize')
const isWatermark = computed(() => props.feature === 'watermark')
const isToGif = computed(() => props.feature === 'toGif')
const isCompress = computed(() => props.feature === 'compress')
const isAddAudio = computed(() => props.feature === 'addAudio')
const isRemoveWatermark = computed(() => props.feature === 'removeWatermark')
const isMute = computed(() => props.feature === 'mute')
const isSpeed = computed(() => props.feature === 'speed')

const formatOptions = [
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
  { value: 'mov', label: 'MOV' },
  { value: 'mkv', label: 'MKV' },
]

const codecOptions = computed(() => {
  if (settings.format === 'mp4') {
    return [
      { value: 'avc', label: 'H.264' },
      { value: 'av1', label: 'AV1' },
    ]
  }
  if (settings.format === 'webm') {
    return [
      { value: 'vp9', label: 'VP9' },
      { value: 'av1', label: 'AV1' },
    ]
  }
  if (settings.format === 'mov') return [{ value: 'avc', label: 'H.264' }]
  return [
    { value: 'avc', label: 'H.264' },
    { value: 'vp9', label: 'VP9' },
    { value: 'av1', label: 'AV1' },
  ]
})

const qualityOptions = computed(() => [
  { value: 'low', label: t('video.low') },
  { value: 'medium', label: t('video.medium') },
  { value: 'high', label: t('video.high') },
  { value: 'very-high', label: t('video.veryHigh') },
])

const resolutionOptions = computed(() => [
  { value: 'original', label: t('video.original') },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
  { value: '480', label: '480p' },
])

const fitOptions = computed(() => [
  { value: 'contain', label: t('video.fitContain') },
  { value: 'cover', label: t('video.fitCover') },
  { value: 'fill', label: t('video.fitFill') },
])

const bitrateOptions = [
  { value: 128, label: '128 kbps' },
  { value: 192, label: '192 kbps' },
  { value: 256, label: '256 kbps' },
  { value: 320, label: '320 kbps' },
]

const audioFormatOptions = [
  { value: 'mp3', label: 'MP3' },
  { value: 'm4a', label: 'M4A' },
  { value: 'ogg', label: 'OGG' },
  { value: 'flac', label: 'FLAC' },
  { value: 'wav', label: 'WAV' },
]

const positionOptions = computed(() => [
  { value: 'top-left', label: t('video.topLeft') },
  { value: 'top-right', label: t('video.topRight') },
  { value: 'bottom-left', label: t('video.bottomLeft') },
  { value: 'bottom-right', label: t('video.bottomRight') },
  { value: 'center', label: t('video.center') },
])

const fpsOptions = [5, 10, 15, 20, 24, 30].map((fps) => ({
  value: fps,
  label: `${fps} fps`,
}))

const gifWidthOptions = [320, 480, 640, 800].map((width) => ({
  value: width,
  label: `${width} px`,
}))

const speedOptions = computed(() => [
  { value: 0.1, label: t('video.speedSlow') },
  { value: 0.2, label: t('video.speedNormal') },
  { value: 0.3, label: t('video.speedFast') },
])

const effectModeOptions = computed(() => [
  { value: 'blur', label: t('video.removeWatermarkBlur') },
  { value: 'mosaic', label: t('video.removeWatermarkMosaic') },
  { value: 'fill', label: t('video.removeWatermarkFill') },
])

/** 视频时间统一保留两位小数，避免探测时长带出多余精度 */
function roundTime(value: number): number {
  return Number(value.toFixed(2))
}

/** 多个不同频率的正弦叠加，得到平滑且不可预测的移动轨迹 */
function smoothNoise(time: number, seed: number): number {
  return (
    0.5 +
    Math.sin(time * 0.9 + seed * 1.3) * 0.25 +
    Math.sin(time * 2.1 + seed * 2.7) * 0.18 +
    Math.sin(time * 4.3 + seed * 0.9) * 0.07
  )
}

/** 按播放时间生成确定性的平滑随机锚点，保证预览与导出结果一致 */
function watermarkAnchorAt(time: number): { x: number; y: number } {
  const t = Math.max(0, time) * Math.max(0.1, settings.watermarkSpeed)
  return {
    x: 0.08 + Math.min(1, Math.max(0, smoothNoise(t, 1))) * 0.84,
    y: 0.08 + Math.min(1, Math.max(0, smoothNoise(t, 5))) * 0.84,
  }
}

const hasAudio = computed(() =>
  isMerge.value
    ? items.value.some((item) => item.info.hasAudio)
    : Boolean(info.value?.hasAudio),
)

const totalMergeDuration = computed(() =>
  items.value.reduce((sum, item) => sum + item.info.duration, 0),
)

const watermarkStyle = computed(() => {
  const fontSize = Math.max(8, (previewWidth.value * settings.sizePercent) / 100)
  const rotation = `rotate(${settings.rotation}deg)`
  const style: Record<string, string> = {
    fontSize: `${fontSize}px`,
    color: settings.color,
    opacity: `${settings.opacity / 100}`,
    transform: rotation,
    textShadow: '0 1px 3px rgba(0, 0, 0, 0.45)',
  }
  if (settings.watermarkRandom) {
    const anchor = watermarkAnchorAt(previewTime.value)
    style.left = `${anchor.x * 100}%`
    style.top = `${anchor.y * 100}%`
    style.transform = `translate(-50%, -50%) ${rotation}`
  } else if (settings.position === 'center') {
    style.left = '50%'
    style.top = '50%'
    style.transform = `translate(-50%, -50%) ${rotation}`
  } else {
    if (settings.position.endsWith('left')) style.left = '2%'
    else style.right = '2%'
    if (settings.position.startsWith('top')) style.top = '2%'
    else style.bottom = '2%'
  }
  return style
})

function isVideoFile(input: File): boolean {
  if (input.type.startsWith('video/')) return true
  const ext = input.name.split('.').pop()?.toLowerCase() ?? ''
  return ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'].includes(ext)
}

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
  resultKind.value = 'file'
}

function revokeVideoUrl() {
  if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
  videoUrl.value = null
}

function setResult(blob: Blob, name: string) {
  clearResult()
  resultBlob.value = blob
  resultUrl.value = URL.createObjectURL(blob)
  resultName.value = name
  resultSize.value = blob.size
  resultKind.value = blob.type.startsWith('video/')
    ? 'video'
    : blob.type.startsWith('image/')
      ? 'image'
      : blob.type.startsWith('audio/')
        ? 'audio'
        : 'file'
}

function resetForFeature() {
  clearResult()
  errorText.value = ''
  progress.value = 0
  if (isAddAudio.value) {
    clearAudioFile()
    settings.audioStart = 0
    settings.mixOriginal = false
  }
  if (isRemoveWatermark.value) {
    region.value = { x: 0.35, y: 0.42, width: 0.3, height: 0.16 }
    effectMode.value = 'blur'
    effectStrength.value = 12
  }
  if (!info.value) return
  if (isToGif.value) {
    settings.start = 0
    settings.end = roundTime(Math.min(info.value.duration, 10))
  } else if (isTrim.value) {
    settings.start = 0
    settings.end = roundTime(info.value.duration)
  }
}

async function loadAudioFile(input: File) {
  audioError.value = ''
  try {
    const buffer = await decodeAudioFile(input)
    audioFile.value = input
    audioDuration.value = buffer.duration
    if (settings.audioStart > (info.value?.duration ?? 0)) settings.audioStart = 0
  } catch {
    audioError.value = t('video.addAudioDecodeError')
  }
}

function clearAudioFile() {
  audioFile.value = null
  audioDuration.value = 0
  audioError.value = ''
}

async function loadFile(input: File) {
  if (!isVideoFile(input)) {
    errorText.value = t('video.unsupported')
    return
  }
  errorText.value = ''
  clearResult()
  revokeVideoUrl()
  const url = URL.createObjectURL(input)
  try {
    const probed = await probeVideo(input)
    file.value = input
    videoUrl.value = url
    info.value = probed
    settings.start = 0
    settings.end = roundTime(isToGif.value ? Math.min(probed.duration, 10) : probed.duration)
    settings.width = probed.width
    settings.height = probed.height
    settings.keepAudio = probed.hasAudio
    await nextTick()
    observePreview()
  } catch {
    URL.revokeObjectURL(url)
    errorText.value = t('video.unsupported')
  }
}

async function addMergeFiles(files: File[]) {
  errorText.value = ''
  clearResult()
  for (const input of files) {
    if (!isVideoFile(input)) continue
    try {
      const probed = await probeVideo(input)
      items.value.push({
        id: `video-${mergeId++}`,
        file: input,
        url: URL.createObjectURL(input),
        info: probed,
      })
      if (probed.hasAudio) settings.keepAudio = true
    } catch {
      errorText.value = t('video.unsupported')
    }
  }
}

function moveItem(index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= items.value.length) return
  const list = items.value
  ;[list[index], list[next]] = [list[next], list[index]]
}

function removeItem(index: number) {
  const item = items.value[index]
  if (!item) return
  URL.revokeObjectURL(item.url)
  items.value.splice(index, 1)
  clearResult()
}

function clearItems() {
  for (const item of items.value) URL.revokeObjectURL(item.url)
  items.value = []
  clearResult()
}

function clearFile() {
  if (isProcessing.value) return
  resetForFeature()
  revokeVideoUrl()
  file.value = null
  info.value = null
}

function observePreview() {
  resizeObserver?.disconnect()
  const el = previewWrap.value
  if (!el) return
  previewWidth.value = el.clientWidth || 560
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width
    if (width) previewWidth.value = width
  })
  resizeObserver.observe(el)
}

function targetSize(source: Pick<VideoInfo, 'width' | 'height'>) {
  if (isResize.value) {
    return {
      ...(settings.width > 0 ? { width: settings.width } : {}),
      ...(settings.height > 0 ? { height: settings.height } : {}),
    }
  }
  if (settings.resolution === 'original') return {}
  const target = settings.resolution === '1080' ? 1080 : settings.resolution === '720' ? 720 : 480
  return source.width >= source.height ? { height: target } : { width: target }
}

function outputOptions(size: { width?: number; height?: number }) {
  return {
    format: settings.format,
    codec: settings.codec,
    quality: settings.quality,
    ...(size.width ? { width: size.width } : {}),
    ...(size.height ? { height: size.height } : {}),
    ...(size.width && size.height ? { fit: settings.fit } : {}),
    keepAudio: settings.keepAudio,
    audioBitrate: settings.audioBitrate,
  }
}

function onStartInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.start = roundTime(Math.max(0, Math.min(value, settings.end - 0.05)))
  seekPreview(settings.start)
}

function onEndInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.end = roundTime(
    Math.max(settings.start + 0.05, Math.min(value, info.value?.duration ?? value)),
  )
  seekPreview(settings.end)
}

function syncStartInput(e: Event) {
  ;(e.target as HTMLInputElement).value = String(settings.start)
}

function syncEndInput(e: Event) {
  ;(e.target as HTMLInputElement).value = String(settings.end)
}

function onAudioStartInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.audioStart = roundTime(
    Math.max(0, Math.min(value, info.value?.duration ?? value)),
  )
}

function syncAudioStartInput(e: Event) {
  ;(e.target as HTMLInputElement).value = String(settings.audioStart)
}

function onOriginalVolumeInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.originalVolume = Math.max(0, Math.min(100, Math.round(value)))
}

function onAddedVolumeInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.addedVolume = Math.max(0, Math.min(100, Math.round(value)))
}

function onEffectModeChange(value: string | number) {
  effectMode.value = value as RegionEffectMode
}

function onEffectStrengthInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  effectStrength.value = Math.max(1, Math.min(40, Math.round(value)))
}

function resetRegion() {
  region.value = { x: 0.35, y: 0.42, width: 0.3, height: 0.16 }
}

function onTextInput(e: Event) {
  settings.text = (e.target as HTMLInputElement).value
}

function onNumberFocus(e: FocusEvent) {
  ;(e.target as HTMLInputElement).select()
}

function onSizeInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.sizePercent = Math.max(1, Math.min(50, Math.round(value)))
}

function onOpacityInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.opacity = Math.max(0, Math.min(100, Math.round(value)))
}

function onRotationInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.rotation = Math.max(-180, Math.min(180, Math.round(value)))
}

function onSpeedInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  settings.speed = Math.max(0.25, Math.min(4, Math.round(value * 100) / 100))
}

function onAudioFormatChange(value: string | number) {
  settings.audioFormat = value as AudioOutputFormat
}

function onPositionChange(value: string | number) {
  settings.position = value as WatermarkPosition
}

function onFitChange(value: string | number) {
  settings.fit = value as VideoFit
}

function onResizeWidthInput(e: Event) {
  const width = Math.max(0, Math.round(Number((e.target as HTMLInputElement).value)))
  settings.width = width
  if (settings.lockAspect && info.value && width > 0) {
    settings.height = Math.max(2, Math.round((width * info.value.height) / info.value.width))
  }
}

function onResizeHeightInput(e: Event) {
  const height = Math.max(0, Math.round(Number((e.target as HTMLInputElement).value)))
  settings.height = height
  if (settings.lockAspect && info.value && height > 0) {
    settings.width = Math.max(2, Math.round((height * info.value.width) / info.value.height))
  }
}

function onFormatChange(value: string | number) {
  settings.format = value as VideoOutputFormat
}

function onCodecChange(value: string | number) {
  settings.codec = value as VideoCodec
}

function onQualityChange(value: string | number) {
  settings.quality = value as VideoQuality
}

function onResolutionChange(value: string | number) {
  settings.resolution = value as Resolution
}

function seekPreview(time: number) {
  const video = videoEl.value
  if (!video) return
  video.currentTime = Math.max(0, Math.min(time, info.value?.duration ?? 0))
}

function previewTrim() {
  const video = videoEl.value
  if (!video) return
  video.currentTime = settings.start
  void video.play()
}

function onTimeUpdate() {
  const video = videoEl.value
  if (!video) return
  previewTime.value = video.currentTime
  if (!isTrim.value) return
  if (video.currentTime >= settings.end) {
    video.pause()
    video.currentTime = settings.start
  }
}

function updatePreviewTime() {
  const video = videoEl.value
  if (video) previewTime.value = video.currentTime
}

/** 播放时用 rAF 连续更新预览时间，让随机水印平滑移动 */
function startPreviewLoop() {
  cancelAnimationFrame(previewRaf)
  const tick = () => {
    const video = videoEl.value
    if (!video || video.paused) return
    previewTime.value = video.currentTime
    previewRaf = requestAnimationFrame(tick)
  }
  previewRaf = requestAnimationFrame(tick)
}

function stopPreviewLoop() {
  cancelAnimationFrame(previewRaf)
  previewRaf = 0
  updatePreviewTime()
}

function downloadResult() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

/** 供全页面拖拽导入转发 */
async function addFiles(files: File[]) {
  if (!files.length) return
  if (isMerge.value) {
    await addMergeFiles(files)
  } else {
    await loadFile(files[0])
  }
}

defineExpose({ addFiles })

function baseName(): string {
  return file.value ? getBaseName(file.value.name) : '视频'
}

async function process() {
  if (isProcessing.value) return
  errorText.value = ''
  clearResult()
  const currentFile = file.value
  if (!isMerge.value && !currentFile) {
    errorText.value = t('video.noFile')
    return
  }
  if (isMerge.value && items.value.length < 2) {
    errorText.value = t('video.minMerge')
    return
  }
  if (isWatermark.value && !settings.text.trim()) {
    errorText.value = t('video.noText')
    return
  }
  if (isAddAudio.value && !audioFile.value) {
    errorText.value = t('video.addAudioNoFile')
    return
  }
  if (isExtract.value && !info.value?.hasAudio) {
    errorText.value = t('video.noAudio')
    return
  }
  if (isMute.value && !info.value?.hasAudio) {
    errorText.value = t('video.noAudio')
    return
  }

  isProcessing.value = true
  progress.value = 0
  try {
    if (isExtract.value && currentFile) {
      const blob = await convertAudio(currentFile, {
        format: settings.audioFormat,
        bitrate: settings.audioBitrate,
      })
      setResult(
        blob,
        `${baseName()}.${AUDIO_FORMAT_META[settings.audioFormat].extension}`,
      )
    } else if (isToGif.value && currentFile) {
      const blob = await videoToGif(
        currentFile,
        {
          start: settings.start,
          end: settings.end,
          fps: settings.fps,
          width: settings.gifWidth,
          loop: settings.loop,
        },
        (value) => (progress.value = value),
      )
      setResult(blob, `${baseName()}.gif`)
    } else if (isMerge.value) {
      const size = targetSize(items.value[0].info)
      const blob = await mergeVideos(
        items.value.map((item) => item.file),
        { ...outputOptions(size), frameRate: 30 },
        (value) => (progress.value = value),
      )
      setResult(blob, `合并视频.${VIDEO_FORMAT_META[settings.format].extension}`)
    } else if (isWatermark.value && currentFile && info.value) {
      const size = targetSize(info.value)
      const blob = await processVideoFrames(
        currentFile,
        outputOptions(size),
        (ctx, _width, _height, time) => {
          drawWatermark(ctx.canvas, {
            type: 'text',
            text: settings.text.trim(),
            sizePercent: settings.sizePercent,
            color: settings.color,
            opacity: settings.opacity / 100,
            positions: [settings.position],
            anchors: settings.watermarkRandom ? [watermarkAnchorAt(time)] : undefined,
            irregular: false,
            rotation: settings.rotation,
            image: null,
          })
        },
        (value) => (progress.value = value),
      )
      setResult(blob, `${baseName()}-水印.${VIDEO_FORMAT_META[settings.format].extension}`)
    } else if (isAddAudio.value && currentFile && audioFile.value) {
      const blob = await addAudioToVideo(
        currentFile,
        audioFile.value,
        {
          mixOriginal: settings.mixOriginal,
          originalVolume: settings.originalVolume / 100,
          audioVolume: settings.addedVolume / 100,
          audioStart: settings.audioStart,
          loopAudio: settings.loopAudio,
          audioBitrate: settings.addedAudioBitrate,
        },
        (value) => (progress.value = value),
      )
      const ext = VIDEO_FORMAT_META[inferVideoFormat(currentFile)].extension
      setResult(blob, `${baseName()}-添加音频.${ext}`)
    } else if (isRemoveWatermark.value && currentFile && info.value) {
      const size = targetSize(info.value)
      const effect = createRegionEffect({
        x: region.value.x,
        y: region.value.y,
        width: region.value.width,
        height: region.value.height,
        mode: effectMode.value,
        strength: effectStrength.value,
      })
      const blob = await processVideoFrames(
        currentFile,
        outputOptions(size),
        (ctx, width, height) => effect(ctx, width, height),
        (value) => (progress.value = value),
      )
      setResult(blob, `${baseName()}-去水印.${VIDEO_FORMAT_META[settings.format].extension}`)
    } else if (isMute.value && currentFile) {
      const blob = await removeVideoAudio(
        currentFile,
        (value) => (progress.value = value),
      )
      const ext = VIDEO_FORMAT_META[inferVideoFormat(currentFile)].extension
      setResult(blob, `${baseName()}-去声音.${ext}`)
    } else if (isSpeed.value && currentFile && info.value) {
      const size = targetSize(info.value)
      const blob = await changeVideoSpeed(
        currentFile,
        { ...outputOptions(size), speed: settings.speed },
        (value) => (progress.value = value),
      )
      setResult(blob, `${baseName()}-变速.${VIDEO_FORMAT_META[settings.format].extension}`)
    } else if (currentFile && info.value) {
      const size = targetSize(info.value)
      const blob = await convertVideo(
        currentFile,
        {
          ...outputOptions(size),
          ...(isTrim.value ? { trim: { start: settings.start, end: settings.end } } : {}),
        },
        (value) => (progress.value = value),
      )
      const suffix = isCompress.value ? '压缩' : isTrim.value ? '裁剪' : isResize.value ? '调整尺寸' : '转换'
      setResult(blob, `${baseName()}-${suffix}.${VIDEO_FORMAT_META[settings.format].extension}`)
    }
    progress.value = 1
  } catch {
    errorText.value = t('video.error')
  } finally {
    isProcessing.value = false
  }
}

watch(
  () => settings.format,
  () => {
    const supported = codecOptions.value.map((option) => option.value)
    if (!supported.includes(settings.codec)) {
      settings.codec = supported[0] as VideoCodec
    }
  },
)

watch(
  () => props.feature,
  () => resetForFeature(),
)

watch(
  () => previewWrap.value,
  () => observePreview(),
  { flush: 'post' },
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  cancelAnimationFrame(previewRaf)
  revokeVideoUrl()
  for (const item of items.value) URL.revokeObjectURL(item.url)
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <VideoDropZone
      :multiple="isMerge"
      :disabled="isProcessing"
      @file="loadFile"
      @files="addMergeFiles"
    />

    <section
      v-if="isMerge ? items.length > 0 : Boolean(file)"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ title }}
          </h2>
          <p v-if="!isMerge && info" class="mt-1 break-words text-xs text-gray-500 dark:text-gray-400">
            {{ file?.name }} · {{ formatAudioTime(info.duration) }} · {{ info.width }}×{{ info.height }}
            · {{ formatBytes(file?.size ?? 0) }}
          </p>
          <p v-else-if="isMerge" class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('video.totalDuration') }}：{{ formatAudioTime(totalMergeDuration) }}
          </p>
        </div>
        <button
          type="button"
          :disabled="isProcessing"
          class="clear-btn"
          @click="isMerge ? clearItems() : clearFile()"
        >
          {{ t('video.clear') }}
        </button>
      </div>

      <div
        v-if="!isMerge && videoUrl"
        ref="previewWrap"
        class="relative overflow-hidden rounded-md bg-black"
      >
        <video
          ref="videoEl"
          :src="videoUrl"
          controls
          playsinline
          preload="metadata"
          class="max-h-[360px] w-full"
          @play="startPreviewLoop"
          @pause="stopPreviewLoop"
          @ended="stopPreviewLoop"
          @seeked="updatePreviewTime"
          @timeupdate="onTimeUpdate"
        ></video>
        <span
          v-if="isWatermark && settings.text"
          class="pointer-events-none absolute whitespace-nowrap font-semibold"
          :style="watermarkStyle"
        >
          {{ settings.text }}
        </span>
        <RegionSelector
          v-if="isRemoveWatermark"
          v-model="region"
          :aspect-ratio="info ? info.width / info.height : undefined"
          :disabled="isProcessing"
          :min-size="0.02"
        />
      </div>

      <div v-if="isMerge" class="space-y-2">
        <div
          v-for="(item, index) in items"
          :key="item.id"
          class="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2 dark:border-gray-800"
        >
          <span
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400"
          >
            {{ index + 1 }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-gray-900 dark:text-gray-100">
              {{ item.file.name }}
            </p>
            <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {{ formatAudioTime(item.info.duration) }} · {{ item.info.width }}×{{ item.info.height }}
            </p>
          </div>
          <div class="flex shrink-0 items-center">
            <button
              type="button"
              :disabled="index === 0 || isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('video.moveUp')"
              :title="t('video.moveUp')"
              @click="moveItem(index, -1)"
            >
              <ChevronUp :size="14" />
            </button>
            <button
              type="button"
              :disabled="index === items.length - 1 || isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-gray-200 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-700"
              :aria-label="t('video.moveDown')"
              :title="t('video.moveDown')"
              @click="moveItem(index, 1)"
            >
              <ChevronDown :size="14" />
            </button>
            <button
              type="button"
              :disabled="isProcessing"
              class="rounded-md p-1 text-gray-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              :aria-label="t('video.remove')"
              :title="t('video.remove')"
              @click="removeItem(index)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="isAddAudio" class="mt-5 space-y-3">
        <AudioDropZone :disabled="isProcessing" @file="loadAudioFile" />
        <div
          v-if="audioFile"
          class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-gray-200 px-3 py-2 text-xs dark:border-gray-800"
        >
          <span class="min-w-0 truncate text-gray-600 dark:text-gray-300">
            {{ audioFile.name }} · {{ formatAudioTime(audioDuration) }}
          </span>
          <button
            type="button"
            class="clear-btn shrink-0"
            @click="clearAudioFile"
          >
            {{ t('video.addAudioClear') }}
          </button>
        </div>
        <p v-if="audioError" class="text-sm text-red-700 dark:text-red-400">{{ audioError }}</p>
      </div>

      <p v-if="isMute" class="mt-5 text-xs text-gray-500 dark:text-gray-400">
        {{ t('video.muteHint') }}
      </p>

      <p v-if="errorText" class="mt-4 text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>

      <div class="mt-5 flex flex-wrap items-end gap-4">
        <div v-if="!isMute" class="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <template v-if="isAddAudio">
          <div v-if="hasAudio">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.mixOriginal') }}
            </label>
            <div class="flex h-[38px] min-w-0 items-center gap-2">
              <ToggleSwitch
                :model-value="settings.mixOriginal"
                :disabled="isProcessing"
                @update:model-value="settings.mixOriginal = $event"
              />
              <span class="truncate text-xs text-gray-500 dark:text-gray-400">
                {{ t('video.mixOriginalHint') }}
              </span>
            </div>
          </div>
          <div v-if="hasAudio && settings.mixOriginal">
            <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('video.originalVolume') }}</span>
              <span class="flex items-center">
                <input
                  :value="settings.originalVolume"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  :disabled="isProcessing"
                  class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400"
                  @focus="onNumberFocus"
                  @input="onOriginalVolumeInput"
                />
                <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.originalVolume"
                type="range"
                min="0"
                max="100"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onOriginalVolumeInput"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('video.addedVolume') }}</span>
              <span class="flex items-center">
                <input
                  :value="settings.addedVolume"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  :disabled="isProcessing"
                  class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400"
                  @focus="onNumberFocus"
                  @input="onAddedVolumeInput"
                />
                <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.addedVolume"
                type="range"
                min="0"
                max="100"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onAddedVolumeInput"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('video.audioStart') }}</span>
              <span class="flex items-center">
                <input
                  :value="settings.audioStart"
                  type="number"
                  min="0"
                  :max="Math.max(0, info?.duration ?? 0)"
                  step="0.01"
                  :disabled="isProcessing"
                  class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400"
                  @focus="onNumberFocus"
                  @input="onAudioStartInput"
                  @change="syncAudioStartInput"
                />
                <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.audioStart"
                type="range"
                min="0"
                :max="Math.max(0.1, info?.duration ?? 0)"
                step="0.01"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onAudioStartInput"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.loopAudio') }}
            </label>
            <div class="flex h-[38px] items-center">
              <ToggleSwitch
                :model-value="settings.loopAudio"
                :disabled="isProcessing"
                @update:model-value="settings.loopAudio = $event"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.audioBitrate') }}
            </label>
            <SelectField
              :model-value="settings.addedAudioBitrate"
              :options="bitrateOptions"
              :disabled="isProcessing"
              @update:model-value="settings.addedAudioBitrate = Number($event)"
            />
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('video.addAudioFormatHint') }}
            </p>
          </div>
        </template>

        <template v-if="isRemoveWatermark">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.removeWatermarkMode') }}
            </label>
            <SelectField
              :model-value="effectMode"
              :options="effectModeOptions"
              :disabled="isProcessing"
              @update:model-value="onEffectModeChange"
            />
          </div>
          <div v-if="effectMode !== 'fill'">
            <label class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300">
              <span>{{ t('video.removeWatermarkStrength') }}</span>
              <span class="flex items-center">
                <input
                  :value="effectStrength"
                  type="number"
                  min="1"
                  max="40"
                  step="1"
                  :disabled="isProcessing"
                  class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400"
                  @focus="onNumberFocus"
                  @input="onEffectStrengthInput"
                />
                <span class="text-xs text-gray-500 dark:text-gray-400">px</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="effectStrength"
                type="range"
                min="1"
                max="40"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onEffectStrengthInput"
              />
            </div>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('video.removeWatermarkHint') }}
              </p>
              <button
                type="button"
                :disabled="isProcessing"
                class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                @click="resetRegion"
              >
                {{ t('video.removeWatermarkReset') }}
              </button>
            </div>
          </div>
        </template>

        <template v-if="isTrim || isToGif">
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.start') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="settings.start"
                    type="number"
                    min="0"
                    :max="Math.max(0, settings.end - 0.05)"
                    step="0.01"
                    :disabled="isProcessing"
                    class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onStartInput"
                    @change="syncStartInput"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.start"
                type="range"
                min="0"
                :max="Math.max(0.1, roundTime(info?.duration ?? 0))"
                step="0.01"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onStartInput"
              />
            </div>
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.end') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="settings.end"
                    type="number"
                    min="0.05"
                    :max="Math.max(0.1, roundTime(info?.duration ?? 0))"
                    step="0.01"
                    :disabled="isProcessing"
                    class="w-16 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onEndInput"
                    @change="syncEndInput"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">s</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.end"
                type="range"
                min="0.1"
                :max="Math.max(0.1, roundTime(info?.duration ?? 0))"
                step="0.01"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onEndInput"
              />
            </div>
          </div>
        </template>

        <template v-if="isExtract">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.audioFormat') }}
            </label>
            <SelectField
              :model-value="settings.audioFormat"
              :options="audioFormatOptions"
              :disabled="isProcessing"
              @update:model-value="onAudioFormatChange"
            />
          </div>
          <div v-if="isLossyFormat(settings.audioFormat)">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.audioBitrate') }}
            </label>
            <SelectField
              :model-value="settings.audioBitrate"
              :options="bitrateOptions"
              :disabled="isProcessing"
              @update:model-value="settings.audioBitrate = Number($event)"
            />
          </div>
        </template>

        <template v-if="isToGif">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.fps') }}
            </label>
            <SelectField
              :model-value="settings.fps"
              :options="fpsOptions"
              :disabled="isProcessing"
              @update:model-value="settings.fps = Number($event)"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.gifWidth') }}
            </label>
            <SelectField
              :model-value="settings.gifWidth"
              :options="gifWidthOptions"
              :disabled="isProcessing"
              @update:model-value="settings.gifWidth = Number($event)"
            />
          </div>
        </template>

        <template v-if="isWatermark">
          <div class="sm:col-span-2 lg:col-span-4">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.watermarkText') }}
            </label>
            <input
              :value="settings.text"
              type="text"
              :disabled="isProcessing"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @input="onTextInput"
              @focus="selectAllOnFocus"
            />
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.watermarkSize') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="settings.sizePercent"
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                    :disabled="isProcessing"
                    class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onSizeInput"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.sizePercent"
                type="range"
                min="1"
                max="50"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onSizeInput"
              />
            </div>
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.watermarkOpacity') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="settings.opacity"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    :disabled="isProcessing"
                    class="w-10 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onOpacityInput"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">%</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.opacity"
                type="range"
                min="0"
                max="100"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onOpacityInput"
              />
            </div>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.watermarkColor') }}
            </label>
            <ColorPickerField
              :model-value="settings.color"
              :disabled="isProcessing"
              @update:model-value="settings.color = $event"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.position') }}
            </label>
            <SelectField
              :model-value="settings.position"
              :options="positionOptions"
              :disabled="isProcessing || settings.watermarkRandom"
              @update:model-value="onPositionChange"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.watermarkRandom') }}
            </label>
            <div class="flex h-[38px] items-center gap-2">
              <ToggleSwitch
                :model-value="settings.watermarkRandom"
                :disabled="isProcessing"
                @update:model-value="settings.watermarkRandom = $event"
              />
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('video.watermarkRandomHint') }}
              </span>
            </div>
          </div>
          <div v-if="settings.watermarkRandom">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.moveSpeed') }}
            </label>
            <SelectField
              :model-value="settings.watermarkSpeed"
              :options="speedOptions"
              :disabled="isProcessing"
              @update:model-value="settings.watermarkSpeed = Number($event)"
            />
          </div>
          <div>
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.rotation') }}</span>
              <span class="flex items-center">
                <span class="group/numin inline-flex">
                  <input
                    :value="settings.rotation"
                    type="number"
                    min="-180"
                    max="180"
                    step="1"
                    :disabled="isProcessing"
                    class="w-12 rounded-md border border-transparent bg-transparent px-1 py-px text-right text-xs text-gray-500 transition group-hover/numin:border-gray-300 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:text-gray-400 dark:group-hover/numin:border-gray-600"
                    @focus="onNumberFocus"
                    @input="onRotationInput"
                  />
                </span>
                <span class="text-xs text-gray-500 dark:text-gray-400">°</span>
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.rotation"
                type="range"
                min="-180"
                max="180"
                step="1"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onRotationInput"
              />
            </div>
          </div>
        </template>

        <template v-if="isSpeed">
          <div class="sm:col-span-2 lg:col-span-4">
            <label
              class="mb-1.5 flex items-center justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>{{ t('video.speedFactor') }}</span>
              <span class="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                {{ settings.speed.toFixed(2) }}×
              </span>
            </label>
            <div class="flex h-[38px] items-center">
              <input
                :value="settings.speed"
                type="range"
                min="0.25"
                max="4"
                step="0.05"
                :disabled="isProcessing"
                class="w-full accent-indigo-600 disabled:opacity-50"
                @input="onSpeedInput"
              />
            </div>
            <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              {{ t('video.speedHint') }}
            </p>
          </div>
        </template>

        <template v-if="isResize">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.width') }}
            </label>
            <input
              :value="settings.width"
              type="number"
              min="0"
              :disabled="isProcessing"
              @focus="($event.target as HTMLInputElement).select()"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @input="onResizeWidthInput"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.height') }}
            </label>
            <input
              :value="settings.height"
              type="number"
              min="0"
              :disabled="isProcessing"
              @focus="($event.target as HTMLInputElement).select()"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @input="onResizeHeightInput"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.fit') }}
            </label>
            <SelectField
              :model-value="settings.fit"
              :options="fitOptions"
              :disabled="isProcessing || settings.lockAspect"
              @update:model-value="onFitChange"
            />
          </div>
        </template>

        <template v-if="!isExtract && !isToGif && !isAddAudio">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.outputFormat') }}
            </label>
            <SelectField
              :model-value="settings.format"
              :options="formatOptions"
              :disabled="isProcessing"
              @update:model-value="onFormatChange"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.codec') }}
            </label>
            <SelectField
              :model-value="settings.codec"
              :options="codecOptions"
              :disabled="isProcessing"
              @update:model-value="onCodecChange"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.quality') }}
            </label>
            <SelectField
              :model-value="settings.quality"
              :options="qualityOptions"
              :disabled="isProcessing"
              @update:model-value="onQualityChange"
            />
          </div>
          <div v-if="!isResize">
            <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ t('video.resolution') }}
            </label>
            <SelectField
              :model-value="settings.resolution"
              :options="resolutionOptions"
              :disabled="isProcessing"
              @update:model-value="onResolutionChange"
            />
          </div>
        </template>

        <div v-if="!isAddAudio && !isExtract && !isToGif && hasAudio && settings.keepAudio">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.audioBitrate') }}
          </label>
          <SelectField
            :model-value="settings.audioBitrate"
            :options="bitrateOptions"
            :disabled="isProcessing"
            @update:model-value="settings.audioBitrate = Number($event)"
          />
        </div>
        <div v-if="isResize">
          <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 xl:flex-nowrap">
            <div class="shrink-0">
              <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('video.lockAspect') }}
              </label>
              <div class="flex h-[38px] items-center">
                <ToggleSwitch
                  :model-value="settings.lockAspect"
                  :disabled="isProcessing"
                  @update:model-value="settings.lockAspect = $event"
                />
              </div>
            </div>
            <div v-if="hasAudio" class="min-w-0">
              <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {{ t('video.keepAudio') }}
              </label>
              <div class="flex h-[38px] min-w-0 items-center gap-2">
                <ToggleSwitch
                  :model-value="settings.keepAudio"
                  :disabled="isProcessing"
                  @update:model-value="settings.keepAudio = $event"
                />
                <span class="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">
                  {{ t('video.keepAudioHint') }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div v-if="!isAddAudio && !isResize && !isExtract && !isToGif && hasAudio">
          <label class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {{ t('video.keepAudio') }}
          </label>
          <div class="flex h-[38px] min-w-0 items-center gap-2">
            <ToggleSwitch
              :model-value="settings.keepAudio"
              :disabled="isProcessing"
              @update:model-value="settings.keepAudio = $event"
            />
            <span class="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">
              {{ t('video.keepAudioHint') }}
            </span>
            <button
              v-if="isTrim"
              type="button"
              :disabled="isProcessing"
              class="ml-auto h-[38px] shrink-0 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              @click="previewTrim"
            >
              {{ t('video.previewTrim') }}
            </button>
          </div>
        </div>
        <div v-if="isTrim && !hasAudio" class="self-end">
          <button
            type="button"
            :disabled="isProcessing"
            class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="previewTrim"
          >
            {{ t('video.previewTrim') }}
          </button>
        </div>
      </div>
        <label
          v-if="isToGif"
          class="flex h-[38px] shrink-0 items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
        >
          <ToggleSwitch
            :model-value="settings.loop"
            :disabled="isProcessing"
            @update:model-value="settings.loop = $event"
          />
          {{ t('video.loop') }}
        </label>
        <button
          type="button"
          :disabled="isProcessing"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
          @click="process"
        >
          <LoaderCircle v-if="isProcessing" :size="14" class="animate-spin" />
          <Play v-else :size="14" />
          {{ isProcessing ? t('video.processing') : t('video.process') }}
        </button>
      </div>

      <div v-if="isProcessing" class="mt-3 flex items-center gap-3">
        <div class="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            class="h-full rounded-full bg-indigo-600 transition-[width] dark:bg-indigo-400"
            :style="{ width: `${Math.round(progress * 100)}%` }"
          ></div>
        </div>
        <span class="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
          {{ Math.round(progress * 100) }}%
        </span>
      </div>
    </section>

    <section
      v-if="resultUrl"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('video.result') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <video
        v-if="resultKind === 'video'"
        :src="resultUrl"
        controls
        playsinline
        class="max-h-[360px] w-full rounded-md bg-black"
      ></video>
      <img
        v-else-if="resultKind === 'image'"
        :src="resultUrl"
        alt=""
        class="max-h-[360px] w-full rounded-md object-contain"
      />
      <audio v-else-if="resultKind === 'audio'" :src="resultUrl" controls class="w-full"></audio>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ resultName }} · {{ formatBytes(resultSize) }}
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            @click="downloadResult"
          >
            <Download :size="14" />
            {{ t('video.download') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
