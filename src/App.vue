<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch, type Component } from 'vue'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'
import {
  Moon,
  Sun,
  Images,
  FileText,
  AudioLines,
  Clapperboard,
  CloudDownload,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Check,
  ArrowUp,
  ImagePlus,
  ArrowLeftRight,
  Lightbulb,
  Menu,
  Briefcase,
  Calculator,
  Lock,
  Ruler,
  Code2,
  Search,
  Heart,
} from 'lucide-vue-next'
import AudioCompressTool from '@/components/AudioCompressTool.vue'
import AudioConvertTool from '@/components/AudioConvertTool.vue'
import AudioDenoiseTool from '@/components/AudioDenoiseTool.vue'
import AudioLoudnessTool from '@/components/AudioLoudnessTool.vue'
import AudioMergeTool from '@/components/AudioMergeTool.vue'
import AudioReverseTool from '@/components/AudioReverseTool.vue'
import AudioSpeedPitchTool from '@/components/AudioSpeedPitchTool.vue'
import AudioTagsTool from '@/components/AudioTagsTool.vue'
import AudioTranscribeTool from '@/components/AudioTranscribeTool.vue'
import AudioTrimTool from '@/components/AudioTrimTool.vue'
import AudioVolumeTool from '@/components/AudioVolumeTool.vue'
import DocConvertTool from '@/components/DocConvertTool.vue'
import DropZone from '@/components/DropZone.vue'
import FeedbackDialog from '@/components/FeedbackDialog.vue'
import FeatureHeader from '@/components/FeatureHeader.vue'
import ExcelTool from '@/components/ExcelTool.vue'
import PdfTool from '@/components/PdfTool.vue'
import PdfOcrTool from '@/components/PdfOcrTool.vue'
import PdfExtraTool from '@/components/PdfExtraTool.vue'
import PdfSignatureTool from '@/components/PdfSignatureTool.vue'
import PdfImagesTool from '@/components/PdfImagesTool.vue'
import AiCutoutTool from '@/components/AiCutoutTool.vue'
import AiUpscaleTool from '@/components/AiUpscaleTool.vue'
import ImageCropTool from '@/components/ImageCropTool.vue'
import ImagePrivacyTool from '@/components/ImagePrivacyTool.vue'
import InpaintTool from '@/components/InpaintTool.vue'
import LongImageSplitTool from '@/components/LongImageSplitTool.vue'
import ImageSettings from '@/components/ImageSettings.vue'
import ColorPreview from '@/components/ColorPreview.vue'
import ColorSettings from '@/components/ColorSettings.vue'
import CutoutPreview from '@/components/CutoutPreview.vue'
import CutoutSettings from '@/components/CutoutSettings.vue'
import GifCropTool from '@/components/GifCropTool.vue'
import GifTool from '@/components/GifTool.vue'
import GridSettings from '@/components/GridSettings.vue'
import RestorePreview from '@/components/RestorePreview.vue'
import RestoreSettings from '@/components/RestoreSettings.vue'
import PresetPreview from '@/components/PresetPreview.vue'
import PresetSettings from '@/components/PresetSettings.vue'
import StitchTool from '@/components/StitchTool.vue'
import SvgToPngTool from '@/components/SvgToPngTool.vue'
import OfficeTool from '@/components/OfficeTool.vue'
import DigitalTool from '@/components/DigitalTool.vue'
import SecurityTool from '@/components/SecurityTool.vue'
import UnitsTool from '@/components/UnitsTool.vue'
import DevTool from '@/components/DevTool.vue'
import SponsorDialog from '@/components/SponsorDialog.vue'
import VideoTool from '@/components/VideoTool.vue'
import VideoLosslessTool from '@/components/VideoLosslessTool.vue'
import VideoFramesTool from '@/components/VideoFramesTool.vue'
import GifToVideoTool from '@/components/GifToVideoTool.vue'
import SubtitleTool from '@/components/SubtitleTool.vue'
import SubtitleEditorTool from '@/components/SubtitleEditorTool.vue'
import IdPhotoTool from '@/components/IdPhotoTool.vue'
import VideoExtractTool from '@/components/VideoExtractTool.vue'
import WatermarkPreview from '@/components/WatermarkPreview.vue'
import WatermarkSettings from '@/components/WatermarkSettings.vue'
import Toolbar from '@/components/Toolbar.vue'
import TaskList from '@/components/TaskList.vue'
import ImagePreview from '@/components/ImagePreview.vue'
import SeasonBackground from '@/components/SeasonBackground.vue'
import CommandPalette from '@/components/CommandPalette.vue'
import { useTaskQueue } from '@/composables/useTaskQueue'
import {
  createBlobHandoffBuilder,
  registerToolNavigator,
  useHandoffTarget,
} from '@/composables/useToolHandoff'
import { IMAGE_FEATURES } from '@/utils/imageFeatures'
import { DEV_FEATURES } from '@/utils/devFeatures'
import {
  parseToolHash,
  toolHash,
  TOOL_ENTRY_MAP,
  type ToolEntry,
  type ToolGroup,
} from '@/utils/toolIndex'
import { AUDIO_FEATURES } from '@/utils/audioFeatures'
import { VIDEO_FEATURES } from '@/utils/videoFeatures'
import {
  EXTRACT_FEATURES,
  hasRemoteExtractService,
  isExtractFeatureAvailable,
  isLocalExtractPage,
} from '@/utils/extractFeatures'
import { DOC_FEATURES } from '@/utils/docFeatures'
import { CONVERT_FEATURES, CONVERT_FEATURE_MAP } from '@/utils/convertFeatures'
import { OFFICE_FEATURES } from '@/utils/officeFeatures'
import { DIGITAL_FEATURES } from '@/utils/digitalFeatures'
import { SECURITY_FEATURES } from '@/utils/securityFeatures'
import { UNIT_FEATURES } from '@/utils/unitFeatures'
import { useTheme } from '@/composables/useTheme'
import { moveListboxFocus } from '@/utils/listboxKeyboard'
import { useI18n } from '@/composables/useI18n'
import { blobToExt } from '@/utils/format'
import { splitIcoBySize } from '@/utils/image'
import type { ImageTask, ProcessSettings } from '@/types'

const { theme, toggleTheme } = useTheme()
const { locale, t, toggleLocale } = useI18n()
const feedbackOpen = ref(false)
const sponsorOpen = ref(false)

/** 侧边栏是否收起 */
const sidebarCollapsed = ref(false)
/** 展开按钮是否可见（等抽屉收起动画结束后再出现） */
const expandVisible = ref(false)
let expandTimer: ReturnType<typeof setTimeout> | null = null

function collapseSidebar() {
  sidebarCollapsed.value = true
  if (expandTimer) clearTimeout(expandTimer)
  expandTimer = setTimeout(() => {
    expandVisible.value = true
  }, 300)
}

function expandSidebar() {
  if (expandTimer) clearTimeout(expandTimer)
  expandVisible.value = false
  sidebarCollapsed.value = false
}

/** 桌面断点：侧边栏在此宽度以上为固定栏，以下为抽屉 */
const desktopQuery = window.matchMedia('(min-width: 1024px)')
const isDesktop = ref(desktopQuery.matches)
/** 移动端侧边栏抽屉是否展开 */
const mobileSidebarOpen = ref(false)
/** 菜单按钮是否可见：抽屉收起动画结束后再显示 */
const mobileMenuVisible = ref(true)
/** 侧边栏可见性：桌面端跟随收起状态，移动端跟随抽屉开关 */
const sidebarVisible = computed(() =>
  isDesktop.value ? !sidebarCollapsed.value : mobileSidebarOpen.value,
)

function openMobileSidebar() {
  mobileMenuVisible.value = false
  mobileSidebarOpen.value = true
}

function closeMobileSidebar() {
  mobileSidebarOpen.value = false
}

/** 侧边栏收起按钮：桌面端折叠侧栏，移动端关闭抽屉 */
function closeSidebar() {
  if (isDesktop.value) collapseSidebar()
  else closeMobileSidebar()
}

function onDesktopChange(event: MediaQueryListEvent) {
  isDesktop.value = event.matches
  if (event.matches) {
    mobileSidebarOpen.value = false
    mobileMenuVisible.value = true
  }
}

function onKeydown(event: KeyboardEvent) {
  const shortcut = event.key.toLowerCase()
  if ((event.metaKey || event.ctrlKey) && shortcut === 'f') {
    event.preventDefault()
    paletteOpen.value = true
    return
  }
  if (event.key === 'Escape' && paletteOpen.value) {
    paletteOpen.value = false
    return
  }
  if (event.key === 'Escape' && mobileSidebarOpen.value) closeMobileSidebar()
}

// 抽屉展开时锁定页面滚动，避免背景跟随滑动
watch(mobileSidebarOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

onMounted(() => {
  window.addEventListener('dragenter', onWindowDragEnter)
  window.addEventListener('dragleave', onWindowDragLeave)
  window.addEventListener('dragover', onWindowDragOver)
  window.addEventListener('drop', onWindowDrop)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('hashchange', onHashChange)
  desktopQuery.addEventListener('change', onDesktopChange)
  const initial = parseToolHash(window.location.hash)
  if (initial) openToolEntry(initial)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onWindowDragEnter)
  window.removeEventListener('dragleave', onWindowDragLeave)
  window.removeEventListener('dragover', onWindowDragOver)
  window.removeEventListener('drop', onWindowDrop)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('hashchange', onHashChange)
  desktopQuery.removeEventListener('change', onDesktopChange)
  registerToolNavigator(null)
  document.body.style.overflow = ''
  if (expandTimer) clearTimeout(expandTimer)
})

/** 侧边栏导航项（第一项为当前可用工具，其余为后续规划） */
const navItems = IMAGE_FEATURES.map((item) => ({
  ...item,
  available: item.available !== false,
}))

/** 当前选中项 */
const selectedTool = ref('image')
/** 当前激活的工具面板 */
const activeTool = ref<
  | 'image'
  | 'watermark'
  | 'color'
  | 'preset'
  | 'grid'
  | 'cutout'
  | 'aiCutout'
  | 'idPhoto'
  | 'aiUpscale'
  | 'imageCrop'
  | 'imagePrivacy'
  | 'inpaint'
  | 'longSplit'
  | 'stitch'
  | 'gif'
  | 'restore'
  | 'gifCrop'
  | 'svgToPng'
  | 'audio'
  | 'dev'
  | 'video'
  | 'doc'
  | 'convert'
  | 'extract'
  | 'office'
  | 'digital'
  | 'security'
  | 'unit'
>('image')
/** 侧边栏图片工具下拉菜单（仅点击触发器切换展开状态） */
const toolMenuOpen = ref(false)
/** 音频处理下拉菜单与当前音频项 */
const audioMenuOpen = ref(false)
const selectedAudio = ref(AUDIO_FEATURES[0].key)
/** 视频处理下拉菜单与当前视频项 */
const videoMenuOpen = ref(false)
const selectedVideo = ref(VIDEO_FEATURES[0].key)
/** 文档处理下拉菜单与当前文档项 */
const docMenuOpen = ref(false)
const selectedDoc = ref(DOC_FEATURES[0].key)
const selectedDocFeature = computed(() => DOC_FEATURES.find((item) => item.key === selectedDoc.value))
const isPdfDoc = computed(() => selectedDocFeature.value?.kind === 'pdf')
const isExcelDoc = computed(() => selectedDocFeature.value?.kind === 'excel')
/** 页码、裁剪、表单、盖章、对比、修复与拼版由独立组件承载 */
const isPdfExtra = computed(() =>
  [
    'pdfPageNumbers',
    'pdfCrop',
    'pdfForm',
    'pdfStamp',
    'pdfCompare',
    'pdfRepair',
    'pdfNup',
  ].includes(selectedDoc.value),
)
const isPdfImages = computed(() => selectedDoc.value === 'pdfExtractImages')
const isPdfSignature = computed(() => selectedDoc.value === 'pdfSignature')
/** 文档转换下拉菜单与当前转换项 */
const convertMenuOpen = ref(false)
const selectedConvert = ref(CONVERT_FEATURES[0].key)
/** 视频解析下拉菜单与当前解析项 */
const extractMenuOpen = ref(false)
const selectedExtract = ref<string>(EXTRACT_FEATURES[0].key)
/** 办公辅助下拉菜单与当前工具项 */
const officeMenuOpen = ref(false)
const selectedOffice = ref<string>(OFFICE_FEATURES[0].key)
/** 数字工具下拉菜单与当前工具项 */
const digitalMenuOpen = ref(false)
const selectedDigital = ref<string>(DIGITAL_FEATURES[0].key)
/** 加密工具下拉菜单与当前工具项 */
const securityMenuOpen = ref(false)
const selectedSecurity = ref<string>(SECURITY_FEATURES[0].key)
/** 单位转换下拉菜单与当前分类 */
const unitMenuOpen = ref(false)
const selectedUnit = ref<string>(UNIT_FEATURES[0].key)
/** 开发工具下拉菜单与当前工具项 */
const devMenuOpen = ref(false)
const selectedDev = ref<string>(DEV_FEATURES[0].key)
/** 全局工具搜索面板 */
const paletteOpen = ref(false)

/** 当前应出现在地址栏里的工具 */
const currentToolEntry = computed<ToolEntry | null>(() => {
  let group: ToolGroup
  let key: string
  if (activeTool.value === 'audio') {
    group = 'audio'
    key = selectedAudio.value
  } else if (activeTool.value === 'video') {
    group = 'video'
    key = selectedVideo.value
  } else if (activeTool.value === 'doc') {
    group = 'doc'
    key = selectedDoc.value
  } else if (activeTool.value === 'convert') {
    group = 'convert'
    key = selectedConvert.value
  } else if (activeTool.value === 'extract') {
    group = 'extract'
    key = selectedExtract.value
  } else if (activeTool.value === 'office') {
    group = 'office'
    key = selectedOffice.value
  } else if (activeTool.value === 'digital') {
    group = 'digital'
    key = selectedDigital.value
  } else if (activeTool.value === 'security') {
    group = 'security'
    key = selectedSecurity.value
  } else if (activeTool.value === 'unit') {
    group = 'unit'
    key = selectedUnit.value
  } else if (activeTool.value === 'dev') {
    group = 'dev'
    key = selectedDev.value
  } else {
    group = 'image'
    key = activeTool.value
  }
  return TOOL_ENTRY_MAP.get(`${group}/${key}`) ?? null
})

/** 打开搜索面板选中的工具 */
function openToolEntry(entry: ToolEntry) {
  previewTask.value = null
  if (entry.group === 'image') {
    selectedTool.value = entry.key
    activeTool.value = entry.key as typeof activeTool.value
  } else {
    if (entry.group === 'audio') selectedAudio.value = entry.key
    else if (entry.group === 'video') selectedVideo.value = entry.key
    else if (entry.group === 'doc') selectedDoc.value = entry.key
    else if (entry.group === 'convert') selectedConvert.value = entry.key
    else if (entry.group === 'extract') selectedExtract.value = entry.key
    else if (entry.group === 'office') selectedOffice.value = entry.key
    else if (entry.group === 'digital') selectedDigital.value = entry.key
    else if (entry.group === 'security') selectedSecurity.value = entry.key
    else if (entry.group === 'unit') selectedUnit.value = entry.key
    else if (entry.group === 'dev') selectedDev.value = entry.key
    activeTool.value = entry.group
  }
  closeMobileSidebar()
}

/** 地址栏 hash 与当前工具同步；使用 replaceState 避免污染后退历史 */
watch(currentToolEntry, (entry) => {
  if (!entry) return
  const hash = toolHash(entry.group, entry.key)
  if (window.location.hash === hash) return
  try {
    history.replaceState(history.state, '', hash)
  } catch {
    // 特殊环境下忽略
  }
})

function onHashChange() {
  const entry = parseToolHash(window.location.hash)
  if (entry && entry.id !== currentToolEntry.value?.id) openToolEntry(entry)
}

/** 跨工具流转：由总线按工具 ID 切换到目标工具 */
registerToolNavigator((toolId) => {
  const entry = TOOL_ENTRY_MAP.get(toolId)
  if (entry) openToolEntry(entry)
})

/** 主区域顶部的功能主标题；办公辅助与视频解析自带标题，不在此重复 */
const activeModuleHeader = computed<{ icon: Component; title: string } | null>(() => {
  const nav = navItems.find((item) => item.key === selectedTool.value)
  if (nav && activeTool.value === nav.key) return { icon: nav.icon, title: t(nav.labelKey) }
  if (activeTool.value === 'audio') {
    const feature = AUDIO_FEATURES.find((item) => item.key === selectedAudio.value) ?? AUDIO_FEATURES[0]
    return { icon: feature.icon, title: t(feature.labelKey) }
  }
  if (activeTool.value === 'video') {
    const feature = VIDEO_FEATURES.find((item) => item.key === selectedVideo.value) ?? VIDEO_FEATURES[0]
    return { icon: feature.icon, title: t(feature.labelKey) }
  }
  if (activeTool.value === 'doc') {
    return selectedDocFeature.value
      ? { icon: selectedDocFeature.value.icon, title: t(selectedDocFeature.value.labelKey) }
      : null
  }
  if (activeTool.value === 'convert') {
    const feature = CONVERT_FEATURE_MAP.get(selectedConvert.value)
    return feature ? { icon: feature.icon, title: t(feature.labelKey) } : null
  }
  if (activeTool.value === 'dev') {
    const feature = DEV_FEATURES.find((item) => item.key === selectedDev.value) ?? DEV_FEATURES[0]
    return { icon: feature.icon, title: t(feature.labelKey) }
  }
  return null
})
/** 视频解析通过 Worker 解析各平台公开内容；未配置 Worker 地址时保持占位 */
const extractComingSoon = !isLocalExtractPage() && !hasRemoteExtractService()
/** 侧边栏是否已滚动，用于让吸顶标题底部贴合内容 */
const sidebarScrolled = ref(false)

function onSidebarScroll(e: Event) {
  sidebarScrolled.value = (e.target as HTMLElement).scrollTop > 0
}

function toggleImageMenu() {
  toolMenuOpen.value = !toolMenuOpen.value
  if (toolMenuOpen.value) {
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    // 展开即切换到图片处理分组
    if (
      activeTool.value === 'audio' ||
      activeTool.value === 'video' ||
      activeTool.value === 'doc' ||
      activeTool.value === 'convert' ||
      activeTool.value === 'extract' ||
      activeTool.value === 'office' ||
      activeTool.value === 'digital' ||
      activeTool.value === 'security' ||
      activeTool.value === 'unit' ||
      activeTool.value === 'dev'
    ) {
      previewTask.value = null
      activeTool.value = selectedTool.value as typeof activeTool.value
    }
  }
}

function toggleAudioMenu() {
  audioMenuOpen.value = !audioMenuOpen.value
  if (audioMenuOpen.value) {
    toolMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    // 展开即切换到音频处理分组
    if (activeTool.value !== 'audio') {
      previewTask.value = null
      activeTool.value = 'audio'
    }
  }
}

function toggleVideoMenu() {
  videoMenuOpen.value = !videoMenuOpen.value
  if (videoMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    // 展开即切换到视频处理分组
    if (activeTool.value !== 'video') {
      previewTask.value = null
      activeTool.value = 'video'
    }
  }
}

/** 文档处理菜单展开与项切换 */
function toggleDocMenu() {
  docMenuOpen.value = !docMenuOpen.value
  if (docMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'doc') {
      previewTask.value = null
      activeTool.value = 'doc'
    }
  }
}

function selectDoc(key: string) {
  selectedDoc.value = key
  if (activeTool.value !== 'doc') previewTask.value = null
  activeTool.value = 'doc'
  closeMobileSidebar()
}

/** 文档转换菜单展开与项切换 */
function toggleConvertMenu() {
  convertMenuOpen.value = !convertMenuOpen.value
  if (convertMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'convert') {
      previewTask.value = null
      activeTool.value = 'convert'
    }
  }
}

function selectConvert(key: string) {
  selectedConvert.value = key
  if (activeTool.value !== 'convert') previewTask.value = null
  activeTool.value = 'convert'
  closeMobileSidebar()
}

/** 视频解析菜单展开与项切换 */
function toggleExtractMenu() {
  if (extractComingSoon) return
  extractMenuOpen.value = !extractMenuOpen.value
  if (extractMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'extract') {
      previewTask.value = null
      activeTool.value = 'extract'
    }
  }
}

function selectExtract(key: string) {
  if (!isExtractFeatureAvailable(key)) return
  selectedExtract.value = key
  if (activeTool.value !== 'extract') previewTask.value = null
  activeTool.value = 'extract'
  closeMobileSidebar()
}

/** 办公辅助菜单展开与项切换 */
function toggleOfficeMenu() {
  officeMenuOpen.value = !officeMenuOpen.value
  if (officeMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'office') {
      previewTask.value = null
      activeTool.value = 'office'
    }
  }
}

function selectOffice(key: string) {
  selectedOffice.value = key
  if (activeTool.value !== 'office') previewTask.value = null
  activeTool.value = 'office'
  closeMobileSidebar()
}

/** 数字工具菜单展开与项切换 */
function toggleDigitalMenu() {
  digitalMenuOpen.value = !digitalMenuOpen.value
  if (digitalMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'digital') {
      previewTask.value = null
      activeTool.value = 'digital'
    }
  }
}

function selectDigital(key: string) {
  selectedDigital.value = key
  if (activeTool.value !== 'digital') previewTask.value = null
  activeTool.value = 'digital'
  closeMobileSidebar()
}

/** 加密工具菜单展开与项切换 */
function toggleSecurityMenu() {
  securityMenuOpen.value = !securityMenuOpen.value
  if (securityMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    unitMenuOpen.value = false
    devMenuOpen.value = false
    if (activeTool.value !== 'security') {
      previewTask.value = null
      activeTool.value = 'security'
    }
  }
}

function selectSecurity(key: string) {
  selectedSecurity.value = key
  if (activeTool.value !== 'security') previewTask.value = null
  activeTool.value = 'security'
  closeMobileSidebar()
}

/** 单位转换菜单展开与项切换 */
function toggleUnitMenu() {
  unitMenuOpen.value = !unitMenuOpen.value
  if (unitMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    if (activeTool.value !== 'unit') {
      previewTask.value = null
      activeTool.value = 'unit'
    }
  }
}

function selectUnit(key: string) {
  selectedUnit.value = key
  if (activeTool.value !== 'unit') previewTask.value = null
  activeTool.value = 'unit'
  closeMobileSidebar()
}

/** 开发工具菜单展开与项切换 */
function toggleDevMenu() {
  devMenuOpen.value = !devMenuOpen.value
  if (devMenuOpen.value) {
    toolMenuOpen.value = false
    audioMenuOpen.value = false
    videoMenuOpen.value = false
    docMenuOpen.value = false
    convertMenuOpen.value = false
    extractMenuOpen.value = false
    officeMenuOpen.value = false
    digitalMenuOpen.value = false
    securityMenuOpen.value = false
    unitMenuOpen.value = false
    if (activeTool.value !== 'dev') {
      previewTask.value = null
      activeTool.value = 'dev'
    }
  }
}

function selectDev(key: string) {
  selectedDev.value = key
  if (activeTool.value !== 'dev') previewTask.value = null
  activeTool.value = 'dev'
  closeMobileSidebar()
}

/** 分组菜单展开/收起时同时动画高度，避免切换分组时布局突然跳动 */
const MENU_ENTER_MS = 180
const MENU_LEAVE_MS = 180

function clearMenuStyles(el: HTMLElement) {
  el.style.height = ''
  el.style.opacity = ''
  el.style.transition = ''
  el.style.overflow = ''
}

const menuTransition = {
  beforeEnter(el: Element) {
    const menu = el as HTMLElement
    menu.style.height = '0'
    menu.style.opacity = '0'
    menu.style.overflow = 'hidden'
  },
  enter(el: Element, done: () => void) {
    const menu = el as HTMLElement
    const target = menu.scrollHeight
    menu.style.transition = `height ${MENU_ENTER_MS}ms ease, opacity ${MENU_ENTER_MS}ms ease`
    requestAnimationFrame(() => {
      menu.style.height = `${target}px`
      menu.style.opacity = '1'
    })
    window.setTimeout(() => {
      clearMenuStyles(menu)
      done()
    }, MENU_ENTER_MS + 20)
  },
  beforeLeave(el: Element) {
    const menu = el as HTMLElement
    menu.style.height = `${menu.offsetHeight}px`
    menu.style.overflow = 'hidden'
    menu.style.transition = `height ${MENU_LEAVE_MS}ms ease, opacity ${MENU_LEAVE_MS}ms ease`
  },
  leave(el: Element, done: () => void) {
    const menu = el as HTMLElement
    requestAnimationFrame(() => {
      menu.style.height = '0'
      menu.style.opacity = '0'
    })
    window.setTimeout(() => {
      clearMenuStyles(menu)
      done()
    }, MENU_LEAVE_MS + 20)
  },
}

/** 切换工具（下拉菜单保持展开，便于连续切换） */
function selectTool(key: string) {
  const item = navItems.find((tool) => tool.key === key)
  if (!item) return
  if (!item.available) {
    showToast(`${t(item.labelKey)} · ${t('nav.soon')}`)
    return
  }
  selectedTool.value = key
  if (activeTool.value !== key) previewTask.value = null
  activeTool.value = key as typeof activeTool.value
  closeMobileSidebar()
}

/** 切换音频处理项（下拉菜单保持展开） */
function selectAudio(key: string) {
  const feature = AUDIO_FEATURES.find((item) => item.key === key)
  if (feature?.available === false) {
    showToast(`${t(feature.labelKey)} · ${t('nav.soon')}`)
    return
  }
  selectedAudio.value = key
  if (activeTool.value !== 'audio') previewTask.value = null
  activeTool.value = 'audio'
  closeMobileSidebar()
}

/** 切换视频处理项（下拉菜单保持展开） */
function selectVideo(key: string) {
  const feature = VIDEO_FEATURES.find((item) => item.key === key)
  if (feature?.available === false) {
    showToast(`${t(feature.labelKey)} · ${t('nav.soon')}`)
    return
  }
  selectedVideo.value = key
  if (activeTool.value !== 'video') previewTask.value = null
  activeTool.value = 'video'
  closeMobileSidebar()
}

/** 菜单内选中高亮块（切换时滑行） */
const imageMenuRef = ref<HTMLElement | null>(null)
const audioMenuRef = ref<HTMLElement | null>(null)
const videoMenuRef = ref<HTMLElement | null>(null)
const docMenuRef = ref<HTMLElement | null>(null)
const convertMenuRef = ref<HTMLElement | null>(null)
const extractMenuRef = ref<HTMLElement | null>(null)
const officeMenuRef = ref<HTMLElement | null>(null)
const digitalMenuRef = ref<HTMLElement | null>(null)
const securityMenuRef = ref<HTMLElement | null>(null)
const unitMenuRef = ref<HTMLElement | null>(null)
const devMenuRef = ref<HTMLElement | null>(null)
const imageHighlightTop = ref(0)
const imageHighlightHeight = ref(36)
const audioHighlightTop = ref(0)
const audioHighlightHeight = ref(36)
const videoHighlightTop = ref(0)
const videoHighlightHeight = ref(36)
const docHighlightTop = ref(0)
const docHighlightHeight = ref(36)
const convertHighlightTop = ref(0)
const convertHighlightHeight = ref(36)
const extractHighlightTop = ref(0)
const extractHighlightHeight = ref(36)
const officeHighlightTop = ref(0)
const officeHighlightHeight = ref(36)
const digitalHighlightTop = ref(0)
const digitalHighlightHeight = ref(36)
const securityHighlightTop = ref(0)
const securityHighlightHeight = ref(36)
const unitHighlightTop = ref(0)
const unitHighlightHeight = ref(36)
const devHighlightTop = ref(0)
const devHighlightHeight = ref(36)

function updateMenuHighlights() {
  nextTick(() => {
    const measure = (
      container: HTMLElement | null,
      top: typeof imageHighlightTop,
      height: typeof imageHighlightHeight,
    ) => {
      if (!container) return
      const el = container.querySelector<HTMLElement>('[data-selected="true"]')
      if (!el) return
      top.value = el.offsetTop
      height.value = el.offsetHeight
    }
    if (toolMenuOpen.value) measure(imageMenuRef.value, imageHighlightTop, imageHighlightHeight)
    if (audioMenuOpen.value) measure(audioMenuRef.value, audioHighlightTop, audioHighlightHeight)
    if (videoMenuOpen.value) measure(videoMenuRef.value, videoHighlightTop, videoHighlightHeight)
    if (docMenuOpen.value) measure(docMenuRef.value, docHighlightTop, docHighlightHeight)
    if (convertMenuOpen.value) {
      measure(convertMenuRef.value, convertHighlightTop, convertHighlightHeight)
    }
    if (extractMenuOpen.value) {
      measure(extractMenuRef.value, extractHighlightTop, extractHighlightHeight)
    }
    if (officeMenuOpen.value) {
      measure(officeMenuRef.value, officeHighlightTop, officeHighlightHeight)
    }
    if (digitalMenuOpen.value) {
      measure(digitalMenuRef.value, digitalHighlightTop, digitalHighlightHeight)
    }
    if (securityMenuOpen.value) {
      measure(securityMenuRef.value, securityHighlightTop, securityHighlightHeight)
    }
    if (unitMenuOpen.value) {
      measure(unitMenuRef.value, unitHighlightTop, unitHighlightHeight)
    }
    if (devMenuOpen.value) {
      measure(devMenuRef.value, devHighlightTop, devHighlightHeight)
    }
  })
}

watch(
  [
    toolMenuOpen,
    audioMenuOpen,
    videoMenuOpen,
    docMenuOpen,
    convertMenuOpen,
    extractMenuOpen,
    officeMenuOpen,
    digitalMenuOpen,
    securityMenuOpen,
    unitMenuOpen,
    devMenuOpen,
    selectedTool,
    selectedAudio,
    selectedVideo,
    selectedDoc,
    selectedConvert,
    selectedExtract,
    selectedOffice,
    selectedDigital,
    selectedSecurity,
    selectedUnit,
    selectedDev,
    activeTool,
  ],
  updateMenuHighlights,
)

/** 图片处理与水印为独立模块：各自拥有独立的队列与设置 */
const imageQueue = useTaskQueue({ settingsKey: 'qingyan-toolbox:settings' })
const watermarkQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:watermark-settings:v7',
  defaults: { format: 'original', quality: 1 },
  alwaysWatermark: true,
})
const colorQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:color-settings:v1',
  defaults: { format: 'original', quality: 1 },
  applyColor: true,
})
const presetQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:preset-settings:v2',
  defaults: { format: 'original', quality: 1 },
  presetFrame: true,
})
const gridQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:grid-settings:v1',
  defaults: { format: 'original', quality: 1 },
  gridSplit: true,
})
const cutoutQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:cutout-settings:v1',
  defaults: { format: 'image/png', quality: 1 },
  applyCutout: true,
})
const restoreQueue = useTaskQueue({
  settingsKey: 'qingyan-toolbox:restore-settings:v1',
  defaults: { format: 'original', quality: 1 },
  applyRestore: true,
})

const activeQueue = computed(() =>
  activeTool.value === 'watermark'
    ? watermarkQueue
    : activeTool.value === 'color'
      ? colorQueue
      : activeTool.value === 'preset'
        ? presetQueue
        : activeTool.value === 'grid'
          ? gridQueue
          : activeTool.value === 'cutout'
            ? cutoutQueue
            : activeTool.value === 'restore'
              ? restoreQueue
              : imageQueue,
)
const tasks = computed(() => activeQueue.value.tasks.value)
const settings = computed(() => activeQueue.value.settings)
const stats = computed(() => activeQueue.value.stats.value)
const isRunning = computed(() => activeQueue.value.isRunning.value)
const watermarkImageUrl = computed(() => activeQueue.value.watermarkImageUrl.value)
/** 水印预览底图：水印队列中的第一张图片 */
const watermarkPreviewUrl = computed(() => watermarkQueue.tasks.value[0]?.sourceUrl ?? null)
/** 调色预览底图：调色队列中的第一张图片 */
const colorPreviewUrl = computed(() => colorQueue.tasks.value[0]?.sourceUrl ?? null)
/** 常用尺寸预览底图：尺寸队列中的第一张图片 */
const presetPreviewUrl = computed(() => presetQueue.tasks.value[0]?.sourceUrl ?? null)
/** 抠图预览底图：抠图队列中的第一张图片 */
const cutoutPreviewUrl = computed(() => cutoutQueue.tasks.value[0]?.sourceUrl ?? null)
/** 修复预览底图：修复队列中的第一张图片 */
const restorePreviewUrl = computed(() => restoreQueue.tasks.value[0]?.sourceUrl ?? null)
/** 修复队列是否已有图片（自动修复需要图片） */
const restoreHasImage = computed(() => restoreQueue.tasks.value.length > 0)

/** 队列工具的流转来源标识；仅这些队列的产物提供「发送到…」 */
const queueHandoffSource = computed<string | null>(() => {
  if (activeTool.value === 'cutout') return 'image/cutout'
  if (activeTool.value === 'color') return 'image/color'
  return null
})

/** 已完成任务的结果文件，供批量流转使用 */
function doneResultFiles() {
  return tasks.value
    .filter((task) => task.status === 'done' && task.resultBlob)
    .map((task) => {
      const blob = task.resultBlob as Blob
      return { blob, name: `${task.baseName}.${blobToExt(blob)}` }
    })
}

/** 队列批量产物 → image/stitch 或图片转 PDF 等多图工具 */
const queueHandoff = computed(() => {
  const source = queueHandoffSource.value
  if (!source) return null
  const files = doneResultFiles()
  return {
    source,
    meta: files.length ? { kind: 'image' as const, count: files.length } : null,
    build: createBlobHandoffBuilder('image', doneResultFiles),
  }
})

function addFilesToQueue(queue: ReturnType<typeof useTaskQueue>, files: File[]) {
  return queue.addFiles(files).then((skipped) => {
    if (!skipped.length) return
    showToast(
      t('toast.skipped', {
        n: skipped.length,
        names: `${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}`,
      }),
      'error',
    )
  })
}

useHandoffTarget('image/image', (payload) => addFilesToQueue(imageQueue, payload.files))
useHandoffTarget('image/watermark', (payload) => addFilesToQueue(watermarkQueue, payload.files))
useHandoffTarget('image/color', (payload) => addFilesToQueue(colorQueue, payload.files))

function removeTask(id: string) {
  activeQueue.value.removeTask(id)
}

function clearAll() {
  activeQueue.value.clearAll()
}

function cancelProcessing() {
  activeQueue.value.cancelProcessing()
}

function processAll() {
  return activeQueue.value.processAll()
}

function reprocessAll() {
  return activeQueue.value.reprocessAll()
}

function processTask(id: string) {
  return activeQueue.value.processTask(id)
}

/** 当前预览的任务（null 表示未打开预览） */
const previewTask = ref<ImageTask | null>(null)
/** 打开预览的元素（关闭后归还焦点） */
let previewOpener: HTMLElement | null = null

function openPreview(task: ImageTask) {
  previewOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  previewTask.value = task
}

function closePreview() {
  previewTask.value = null
  const opener = previewOpener
  previewOpener = null
  opener?.focus()
}
/** 是否正在生成 ZIP */
const isZipping = ref(false)
/** 主内容滚动容器 */
const contentScrollRef = ref<HTMLElement | null>(null)
/** 是否显示返回顶部按钮（滚动超过一屏后出现） */
const showBackToTop = ref(false)

function onContentScroll() {
  showBackToTop.value = (contentScrollRef.value?.scrollTop ?? 0) > 300
}

function backToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  contentScrollRef.value?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

const toast = ref<{ text: string; type: 'info' | 'error' } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(text: string, type: 'info' | 'error' = 'info') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 4000)
}

/** 图片拼接 / 图片转 GIF 工具实例（全局拖拽导入时转发） */
const stitchRef = ref<InstanceType<typeof StitchTool> | null>(null)
const gifRef = ref<InstanceType<typeof GifTool> | null>(null)
const videoRef = ref<InstanceType<typeof VideoTool> | null>(null)
const videoLosslessRef = ref<InstanceType<typeof VideoLosslessTool> | null>(null)
const videoFramesRef = ref<InstanceType<typeof VideoFramesTool> | null>(null)
const gifToVideoRef = ref<InstanceType<typeof GifToVideoTool> | null>(null)
const subtitleRef = ref<InstanceType<typeof SubtitleTool> | null>(null)
const subtitleEditorRef = ref<InstanceType<typeof SubtitleEditorTool> | null>(null)
/** 无损剪切/合并由独立组件处理，避免 VideoTool 通用链路误判 */
const isLosslessVideo = computed(
  () => selectedVideo.value === 'losslessTrim' || selectedVideo.value === 'losslessMerge',
)
const isStandaloneVideo = computed(() =>
  ['frames', 'gifToVideo', 'subtitle', 'subtitleEditor'].includes(selectedVideo.value),
)
const gifCropRef = ref<InstanceType<typeof GifCropTool> | null>(null)
const svgToPngRef = ref<InstanceType<typeof SvgToPngTool> | null>(null)
const pdfRef = ref<InstanceType<typeof PdfTool> | null>(null)
const pdfOcrRef = ref<InstanceType<typeof PdfOcrTool> | null>(null)
const pdfExtraRef = ref<InstanceType<typeof PdfExtraTool> | null>(null)
const pdfSignatureRef = ref<InstanceType<typeof PdfSignatureTool> | null>(null)
const pdfImagesRef = ref<InstanceType<typeof PdfImagesTool> | null>(null)
const aiCutoutRef = ref<InstanceType<typeof AiCutoutTool> | null>(null)
const idPhotoRef = ref<InstanceType<typeof IdPhotoTool> | null>(null)
const aiUpscaleRef = ref<InstanceType<typeof AiUpscaleTool> | null>(null)
const imageCropRef = ref<InstanceType<typeof ImageCropTool> | null>(null)
const imagePrivacyRef = ref<InstanceType<typeof ImagePrivacyTool> | null>(null)
const inpaintRef = ref<InstanceType<typeof InpaintTool> | null>(null)
const longSplitRef = ref<InstanceType<typeof LongImageSplitTool> | null>(null)
const excelRef = ref<InstanceType<typeof ExcelTool> | null>(null)
const convertRef = ref<InstanceType<typeof DocConvertTool> | null>(null)
const officeRef = ref<InstanceType<typeof OfficeTool> | null>(null)
const digitalRef = ref<InstanceType<typeof DigitalTool> | null>(null)
const devRef = ref<InstanceType<typeof DevTool> | null>(null)
const securityRef = ref<InstanceType<typeof SecurityTool> | null>(null)
const audioLoudnessRef = ref<InstanceType<typeof AudioLoudnessTool> | null>(null)
const audioTagsRef = ref<InstanceType<typeof AudioTagsTool> | null>(null)
const audioTranscribeRef = ref<InstanceType<typeof AudioTranscribeTool> | null>(null)

/** 数字工具中只有文本与进制互转支持导入文件 */
const digitalAcceptsFiles = computed(
  () =>
    activeTool.value === 'digital' &&
    (selectedDigital.value === 'radixToText' || selectedDigital.value === 'textToRadix'),
)

/** 开发工具中支持导入文件的功能 */
const DEV_FILE_FEATURES = new Set(['imageBase64'])

const devAcceptsFiles = computed(
  () => activeTool.value === 'dev' && DEV_FILE_FEATURES.has(selectedDev.value),
)

/** 加密工具中支持导入文件的功能 */
const SECURITY_FILE_FEATURES = new Set([
  'md5',
  'sha1',
  'sha256',
  'sha512',
  'sha3',
  'blake3',
  'md2',
  'base64',
  'base64Decode',
])

const securityAcceptsFiles = computed(
  () =>
    activeTool.value === 'security' && SECURITY_FILE_FEATURES.has(selectedSecurity.value),
)

async function onFiles(files: FileList) {
  if (activeTool.value === 'extract') return
  if (activeTool.value === 'dev') {
    if (devAcceptsFiles.value) await devRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'office') {
    officeRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'digital') {
    if (digitalAcceptsFiles.value) digitalRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'security') {
    if (securityAcceptsFiles.value) securityRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'audio') {
    if (selectedAudio.value === 'loudness') {
      await audioLoudnessRef.value?.addFiles(Array.from(files))
    } else if (selectedAudio.value === 'tags') {
      await audioTagsRef.value?.addFiles(Array.from(files))
    } else if (selectedAudio.value === 'transcribe') {
      await audioTranscribeRef.value?.addFiles(Array.from(files))
    }
    return
  }
  if (activeTool.value === 'stitch') {
    await stitchRef.value?.addFiles(files)
    return
  }
  if (activeTool.value === 'gif') {
    await gifRef.value?.addFiles(files)
    return
  }
  if (activeTool.value === 'video') {
    if (isLosslessVideo.value) {
      await videoLosslessRef.value?.addFiles(Array.from(files))
    } else if (selectedVideo.value === 'frames') {
      await videoFramesRef.value?.addFiles(Array.from(files))
    } else if (selectedVideo.value === 'gifToVideo') {
      await gifToVideoRef.value?.addFiles(Array.from(files))
    } else if (selectedVideo.value === 'subtitle') {
      await subtitleRef.value?.addFiles(Array.from(files))
    } else if (selectedVideo.value === 'subtitleEditor') {
      await subtitleEditorRef.value?.addFiles(Array.from(files))
    } else {
      await videoRef.value?.addFiles(Array.from(files))
    }
    return
  }
  if (activeTool.value === 'gifCrop') {
    await gifCropRef.value?.addFiles(files)
    return
  }
  if (activeTool.value === 'svgToPng') {
    await svgToPngRef.value?.addFiles(files)
    return
  }
  if (activeTool.value === 'aiCutout') {
    await aiCutoutRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'idPhoto') {
    await idPhotoRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'aiUpscale') {
    await aiUpscaleRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'imageCrop') {
    await imageCropRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'imagePrivacy') {
    await imagePrivacyRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'inpaint') {
    await inpaintRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'longSplit') {
    await longSplitRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'doc') {
    const kind = DOC_FEATURES.find((item) => item.key === selectedDoc.value)?.kind
    if (selectedDoc.value === 'pdfOcr') {
      await pdfOcrRef.value?.addFiles(Array.from(files))
    } else if (isPdfSignature.value) {
      await pdfSignatureRef.value?.addFiles(Array.from(files))
    } else if (isPdfImages.value) {
      await pdfImagesRef.value?.addFiles(Array.from(files))
    } else if (isPdfExtra.value) {
      await pdfExtraRef.value?.addFiles(Array.from(files))
    } else if (kind === 'excel') await excelRef.value?.addFiles(Array.from(files))
    else await pdfRef.value?.addFiles(Array.from(files))
    return
  }
  if (activeTool.value === 'convert') {
    convertRef.value?.addFiles(Array.from(files))
    return
  }
  const skipped = await activeQueue.value.addFiles(files)
  if (skipped.length) {
    showToast(
      t('toast.skipped', {
        n: skipped.length,
        names: `${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}`,
      }),
      'error',
    )
  }
}

/** 是否正在拖拽文件到页面（显示提示遮罩） */
const isDragOver = ref(false)
let dragDepth = 0

/** 拖拽内容是否包含文件 */
function hasFiles(e: DragEvent) {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

/** 全页面拖拽导入：阻止浏览器默认打开文件的行为 */
function onWindowDragEnter(e: DragEvent) {
  if (activeTool.value === 'extract') return
  if (activeTool.value === 'dev' && !devAcceptsFiles.value) return
  if (activeTool.value === 'digital' && !digitalAcceptsFiles.value) return
  if (activeTool.value === 'security' && !securityAcceptsFiles.value) return
  if (!hasFiles(e)) return
  e.preventDefault()
  dragDepth++
  isDragOver.value = true
}

function onWindowDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDragOver.value = false
}

function onWindowDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function onWindowDrop(e: DragEvent) {
  dragDepth = 0
  isDragOver.value = false
  if (activeTool.value === 'extract') return
  if (activeTool.value === 'dev' && !devAcceptsFiles.value) return
  if (activeTool.value === 'digital' && !digitalAcceptsFiles.value) return
  if (activeTool.value === 'security' && !securityAcceptsFiles.value) return
  if (!hasFiles(e)) return
  // 上传区已处理（AudioDropZone / VideoDropZone 使用 @drop.prevent）
  if (e.defaultPrevented) return
  e.preventDefault()
  const files = e.dataTransfer?.files
  if (files?.length) onFiles(files)
}

function onUpdateSettings(patch: Partial<ProcessSettings>) {
  Object.assign(activeQueue.value.settings, patch)
}

function onUpdateWatermark(patch: Partial<ProcessSettings['watermark']>) {
  Object.assign(activeQueue.value.settings.watermark, patch)
}

function onUpdateColor(patch: Partial<ProcessSettings['color']>) {
  Object.assign(activeQueue.value.settings.color, patch)
}

function onUpdatePreset(patch: Partial<ProcessSettings['preset']>) {
  Object.assign(activeQueue.value.settings.preset, patch)
}

function onUpdateCutout(patch: Partial<ProcessSettings['cutout']>) {
  Object.assign(activeQueue.value.settings.cutout, patch)
}

function onUpdateRestore(patch: Partial<ProcessSettings['restore']>) {
  Object.assign(activeQueue.value.settings.restore, patch)
}

async function onUploadWatermark(file: File) {
  try {
    await watermarkQueue.setWatermarkImage(file)
  } catch {
    showToast(t('watermark.noImage'), 'error')
  }
}

function clearWatermarkImage() {
  watermarkQueue.clearWatermarkImage()
}

async function onDownload(task: ImageTask) {
  if (!task.resultBlob) return
  const ext = blobToExt(task.resultBlob)

  // ICO 下载：
  // - 全尺寸开 + 勾选了具体尺寸 → ZIP（完整 ICO + 所选单尺寸 ICO）
  // - 全尺寸开且无具体尺寸 → 直接下载完整 .ico
  // - 全尺寸关 → 所选尺寸各一个独立 ICO（多个打包 ZIP）
  if (ext === 'ico') {
    const parts = await splitIcoBySize(task.resultBlob)
    const s = activeQueue.value.settings
    const needZip = s.icoFull ? s.icoSizes.length > 0 : parts.length > 1
    if (needZip) {
      isZipping.value = true
      try {
        const zip = new JSZip()
        if (s.icoFull) {
          zip.file(`${task.baseName}.ico`, task.resultBlob)
        }
        for (const part of parts) {
          if (!s.icoFull || s.icoSizes.includes(part.size)) {
            zip.file(`${task.baseName}-${part.size}.ico`, part.blob)
          }
        }
        const blob = await zip.generateAsync({ type: 'blob' })
        saveAs(blob, `${task.baseName}.zip`)
      } catch (err) {
        showToast(
          t('toast.zipError', { msg: err instanceof Error ? err.message : '未知错误' }),
          'error',
        )
      } finally {
        isZipping.value = false
      }
      return
    }
  }

  saveAs(task.resultBlob, `${task.baseName}.${ext}`)
}

async function onDownloadAll() {
  const doneTasks = tasks.value.filter((t) => t.status === 'done' && t.resultBlob)
  if (doneTasks.length === 0) return

  if (doneTasks.length === 1) {
    // 只有一张时直接下载（多尺寸 ICO 会自行打包）
    await onDownload(doneTasks[0])
    return
  }

  const zip = new JSZip()
  const usedNames = new Set<string>()

  /** 加入文件并处理重名 */
  const addFile = (name: string, blob: Blob) => {
    let finalName = name
    const dot = name.lastIndexOf('.')
    const base = dot === -1 ? name : name.slice(0, dot)
    const ext = dot === -1 ? '' : name.slice(dot)
    let i = 1
    while (usedNames.has(finalName)) {
      finalName = `${base}-${i}${ext}`
      i++
    }
    usedNames.add(finalName)
    zip.file(finalName, blob)
  }

  for (const task of doneTasks) {
    const ext = blobToExt(task.resultBlob)
    // ICO：全尺寸加入完整 .ico，所选具体尺寸各加入独立 ICO
    if (ext === 'ico') {
      const parts = await splitIcoBySize(task.resultBlob!)
      const s = activeQueue.value.settings
      if (s.icoFull) {
        addFile(`${task.baseName}.ico`, task.resultBlob!)
        for (const part of parts) {
          if (s.icoSizes.includes(part.size)) {
            addFile(`${task.baseName}-${part.size}.ico`, part.blob)
          }
        }
      } else if (parts.length > 1) {
        for (const part of parts) {
          addFile(`${task.baseName}-${part.size}.ico`, part.blob)
        }
      } else {
        addFile(`${task.baseName}.ico`, task.resultBlob!)
      }
      continue
    }
    addFile(`${task.baseName}.${ext}`, task.resultBlob!)
  }

  isZipping.value = true
  try {
    const blob = await zip.generateAsync({ type: 'blob' })
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    saveAs(blob, `qingyan-${timestamp}.zip`)
    showToast(t('toast.zipped', { n: doneTasks.length }))
  } catch (err) {
    showToast(
      t('toast.zipError', { msg: err instanceof Error ? err.message : '未知错误' }),
      'error',
    )
  } finally {
    isZipping.value = false
  }
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div
    class="isolate flex h-dvh flex-col overflow-hidden bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100"
  >
    <SeasonBackground :theme="theme" />
    <!-- 顶部标题栏（独立于滚动内容，保持在背景之上） -->
    <header class="relative z-30 select-none">
      <div
        class="flex items-center justify-end gap-2 px-4 pt-4 lg:absolute lg:right-4 lg:top-4 lg:px-0 lg:pt-0"
      >
        <Transition
          enter-active-class="transition duration-300 ease-out"
          enter-from-class="-translate-x-1 opacity-0"
          enter-to-class="translate-x-0 opacity-100"
          leave-active-class="transition duration-100 ease-in"
          leave-from-class="opacity-100"
          leave-to-class="opacity-0"
        >
          <button
            v-if="mobileMenuVisible"
            type="button"
            class="tap-target relative mr-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white/40 text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 lg:hidden dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
            :title="t('nav.menu')"
            :aria-label="t('nav.menu')"
            aria-controls="toolbox-sidebar"
            :aria-expanded="mobileSidebarOpen"
            @click="openMobileSidebar"
          >
            <Menu :size="18" />
          </button>
        </Transition>
        <button
          type="button"
          class="tap-target relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white/40 text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
          :title="t('search.open')"
          :aria-label="t('search.open')"
          @click="paletteOpen = true"
        >
          <Search :size="18" />
        </button>
        <button
          type="button"
          class="tap-target relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white/40 text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
          :title="theme === 'dark' ? t('theme.light') : t('theme.dark')"
          :aria-label="theme === 'dark' ? t('theme.light') : t('theme.dark')"
          @click="toggleTheme"
        >
          <Sun v-if="theme === 'dark'" :size="18" />
          <Moon v-else :size="18" />
        </button>
        <button
          type="button"
          class="tap-target relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white/40 text-xs font-semibold text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
          :title="t('lang.switch')"
          :aria-label="t('lang.switch')"
          @click="toggleLocale"
        >
          {{ locale === 'zh' ? 'EN' : '中' }}
        </button>
        <button
          type="button"
          class="tap-target relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white/40 text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
          :title="t('feedback.button')"
          :aria-label="t('feedback.button')"
          @click="feedbackOpen = true"
        >
          <Lightbulb :size="18" />
        </button>
      </div>
      <div class="mx-auto max-w-5xl px-4 pt-[10px] pb-[5px] text-center sm:px-6 lg:px-8">
        <h1
          class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-5xl tracking-wide text-transparent sm:text-6xl dark:from-indigo-400 dark:to-slate-300"
        >
          清砚工具箱
        </h1>
        <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
          {{ t('subtitle') }}
        </p>
      </div>
    </header>

    <div
      ref="contentScrollRef"
      data-content-scroll
      class="scrollbar-none relative flex min-h-0 flex-1 pb-3"
      :class="mobileSidebarOpen ? 'overflow-hidden' : 'overflow-y-auto'"
      @scroll.passive="onContentScroll"
    >
      <!-- 展开侧边栏按钮（内容区左上角，抽屉收起后出现） -->
      <Transition
        enter-active-class="transition duration-300 ease-out"
        enter-from-class="-translate-x-1 opacity-0"
        enter-to-class="translate-x-0 opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <button
          v-if="expandVisible"
          type="button"
          class="tap-target fixed left-3 top-3 z-40 hidden rounded-full border border-gray-200 bg-white/40 p-2 text-gray-500 shadow-sm transition hover:bg-gray-200/70 hover:text-gray-700 lg:inline-flex dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
          :title="t('nav.expand')"
          :aria-label="t('nav.expand')"
          @click="expandSidebar"
        >
          <PanelLeftOpen :size="18" />
        </button>
      </Transition>

      <!-- 左侧占位：始终保留宽度，收起/展开不影响主内容位置 -->
      <div class="ml-3 hidden w-[240px] shrink-0 lg:block" aria-hidden="true"></div>

      <!-- 移动端抽屉遮罩 -->
      <Transition
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-200 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="mobileSidebarOpen && !isDesktop"
          class="fixed inset-0 z-30 bg-gray-950/40"
          aria-hidden="true"
          @click="closeMobileSidebar"
        ></div>
      </Transition>

      <!-- 侧边栏：桌面端为固定悬浮卡片，移动端为抽屉 -->
      <Transition
        enter-active-class="transition-transform duration-300 ease-out"
        enter-from-class="-translate-x-full"
        enter-to-class="translate-x-0"
        leave-active-class="transition-transform duration-200 ease-in"
        leave-from-class="translate-x-0"
        leave-to-class="-translate-x-full"
        @after-leave="mobileMenuVisible = true"
      >
        <div
          v-if="sidebarVisible"
          id="toolbox-sidebar"
          class="fixed bottom-3 left-3 top-3 z-40 flex w-[240px] flex-col rounded-2xl border border-gray-200 bg-white/30 shadow-lg shadow-gray-200/60 select-none dark:border-gray-800 dark:bg-gray-900/30 dark:shadow-black/30"
        >
          <div class="flex min-h-0 flex-1 flex-col p-3">
            <div class="relative flex items-center justify-center">
              <p class="text-sm font-medium tracking-wider text-gray-500 dark:text-gray-400">
                {{ t('nav.title') }}
              </p>
              <button
                type="button"
                class="tap-target-sm absolute right-0 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 transition hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
                :title="isDesktop ? t('nav.collapse') : t('nav.close')"
                :aria-label="isDesktop ? t('nav.collapse') : t('nav.close')"
                @click="closeSidebar"
              >
                <PanelLeftClose :size="16" />
              </button>
            </div>
            <div
              class="scrollbar-none mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto"
              @scroll.passive="onSidebarScroll"
            >
            <!-- 图片处理下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
<button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  activeTool === 'audio' ||
                  activeTool === 'video' ||
                  activeTool === 'doc' ||
                  activeTool === 'convert' ||
                  activeTool === 'extract' ||
                  activeTool === 'office' ||
                  activeTool === 'digital' ||
                  activeTool === 'security' ||
                  activeTool === 'unit' ||
                  activeTool === 'dev' ||
                  videoMenuOpen ||
                  docMenuOpen ||
                  convertMenuOpen ||
                  extractMenuOpen ||
                  officeMenuOpen ||
                  digitalMenuOpen ||
                  securityMenuOpen ||
                  devMenuOpen
                    ? 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                    : 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                "
                :style="{
                  borderBottomLeftRadius: sidebarScrolled && toolMenuOpen ? '0' : undefined,
                  borderBottomRightRadius: sidebarScrolled && toolMenuOpen ? '0' : undefined,
                }"
                aria-haspopup="listbox"
                :aria-expanded="toolMenuOpen"
                @click="toggleImageMenu"
              >
                <Images :size="18" />
                <span class="flex-1 truncate">{{ t('nav.image') }}</span>
                <ChevronDown
                  :size="16"
                  class="shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-180': toolMenuOpen }"
                />
              </button>
</div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="toolMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="imageMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                  <div
                    v-if="activeTool !== 'audio'"
                    class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                    :style="{
                      height: `${imageHighlightHeight}px`,
                      transform: `translateY(${imageHighlightTop}px)`,
                    }"
                  ></div>
                  <button
                    v-for="tool in navItems"
                    :key="tool.key"
                    type="button"
                    role="option"
                    :aria-selected="tool.key === selectedTool && activeTool !== 'audio'"
                    :data-selected="
                      tool.key === selectedTool && activeTool !== 'audio' ? 'true' : undefined
                    "
                    class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                    :class="
                      tool.key === selectedTool && activeTool !== 'audio'
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                    "
                    @click="selectTool(tool.key)"
                  >
                    <component :is="tool.icon" :size="18" />
                    <span class="flex-1 truncate">{{ t(tool.labelKey) }}</span>
                    <span
                      v-if="!tool.available"
                      class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                    >
                      {{ t('nav.soon') }}
                    </span>
                    <Check
                      v-else-if="tool.key === selectedTool && activeTool !== 'audio'"
                      :size="14"
                      class="shrink-0"
                    />
                  </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 文档处理下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
<button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  activeTool === 'doc'
                    ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                    : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                "
                :style="{
                  borderBottomLeftRadius: sidebarScrolled && docMenuOpen ? '0' : undefined,
                  borderBottomRightRadius: sidebarScrolled && docMenuOpen ? '0' : undefined,
                }"
                aria-haspopup="listbox"
                :aria-expanded="docMenuOpen"
                @click="toggleDocMenu"
              >
                <FileText :size="18" />
                <span class="flex-1 truncate">{{ t('nav.doc') }}</span>
                <ChevronDown
                  :size="16"
                  class="shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-180': docMenuOpen }"
                />
              </button>
</div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="docMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="docMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'doc'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${docHighlightHeight}px`,
                        transform: `translateY(${docHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="featureItem in DOC_FEATURES"
                      :key="featureItem.key"
                      type="button"
                      role="option"
                      :aria-selected="featureItem.key === selectedDoc && activeTool === 'doc'"
                      :data-selected="
                        featureItem.key === selectedDoc && activeTool === 'doc' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        featureItem.key === selectedDoc && activeTool === 'doc'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectDoc(featureItem.key)"
                    >
                      <component :is="featureItem.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(featureItem.labelKey) }}</span>
                      <Check
                        v-if="featureItem.key === selectedDoc && activeTool === 'doc'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 文档转换下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
<button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  activeTool === 'convert'
                    ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                    : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                "
                :style="{
                  borderBottomLeftRadius: sidebarScrolled && convertMenuOpen ? '0' : undefined,
                  borderBottomRightRadius: sidebarScrolled && convertMenuOpen ? '0' : undefined,
                }"
                aria-haspopup="listbox"
                :aria-expanded="convertMenuOpen"
                @click="toggleConvertMenu"
              >
                <ArrowLeftRight :size="18" />
                <span class="flex-1 truncate">{{ t('nav.docConvert') }}</span>
                <ChevronDown
                  :size="16"
                  class="shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-180': convertMenuOpen }"
                />
              </button>
</div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="convertMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="convertMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'convert'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${convertHighlightHeight}px`,
                        transform: `translateY(${convertHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in CONVERT_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedConvert && activeTool === 'convert'"
                      :data-selected="
                        feature.key === selectedConvert && activeTool === 'convert'
                          ? 'true'
                          : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedConvert && activeTool === 'convert'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectConvert(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedConvert && activeTool === 'convert'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 视频处理下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
<button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  activeTool === 'video'
                    ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                    : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                "
                :style="{
                  borderBottomLeftRadius: sidebarScrolled && videoMenuOpen ? '0' : undefined,
                  borderBottomRightRadius: sidebarScrolled && videoMenuOpen ? '0' : undefined,
                }"
                aria-haspopup="listbox"
                :aria-expanded="videoMenuOpen"
                @click="toggleVideoMenu"
              >
                <Clapperboard :size="18" />
                <span class="flex-1 truncate">{{ t('nav.video') }}</span>
                <ChevronDown
                  :size="16"
                  class="shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-180': videoMenuOpen }"
                />
              </button>
</div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="videoMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="videoMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'video'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${videoHighlightHeight}px`,
                        transform: `translateY(${videoHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in VIDEO_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedVideo && activeTool === 'video'"
                      :data-selected="
                        feature.key === selectedVideo && activeTool === 'video' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedVideo && activeTool === 'video'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectVideo(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <span
                        v-if="feature.available === false"
                        class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                      >
                        {{ t('nav.soon') }}
                      </span>
                      <Check
                        v-else-if="feature.key === selectedVideo && activeTool === 'video'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 音频处理下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
<button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                :class="
                  activeTool === 'audio' && !videoMenuOpen
                    ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                    : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                "
                :style="{
                  borderBottomLeftRadius: sidebarScrolled && audioMenuOpen ? '0' : undefined,
                  borderBottomRightRadius: sidebarScrolled && audioMenuOpen ? '0' : undefined,
                }"
                aria-haspopup="listbox"
                :aria-expanded="audioMenuOpen"
                @click="toggleAudioMenu"
              >
                <AudioLines :size="18" />
                <span class="flex-1 truncate">{{ t('nav.audio') }}</span>
                <ChevronDown
                  :size="16"
                  class="shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-180': audioMenuOpen }"
                />
              </button>
</div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="audioMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="audioMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                  <div
                    v-if="activeTool === 'audio'"
                    class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                    :style="{
                      height: `${audioHighlightHeight}px`,
                      transform: `translateY(${audioHighlightTop}px)`,
                    }"
                  ></div>
                  <button
                    v-for="feature in AUDIO_FEATURES"
                    :key="feature.key"
                    type="button"
                    role="option"
                    :aria-selected="feature.key === selectedAudio && activeTool === 'audio'"
                    :data-selected="
                      feature.key === selectedAudio && activeTool === 'audio' ? 'true' : undefined
                    "
                    class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                    :class="
                      feature.key === selectedAudio && activeTool === 'audio'
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                    "
                    @click="selectAudio(feature.key)"
                  >
                    <component :is="feature.icon" :size="18" />
                    <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                    <span
                      v-if="feature.available === false"
                      class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                    >
                      {{ t('nav.soon') }}
                    </span>
                    <Check
                      v-else-if="feature.key === selectedAudio && activeTool === 'audio'"
                      :size="14"
                      class="shrink-0"
                    />
                  </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 视频解析下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  :disabled="extractComingSoon"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                  :class="
                    activeTool === 'extract'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && extractMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && extractMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="extractComingSoon ? false : extractMenuOpen"
                  @click="toggleExtractMenu"
                >
                  <CloudDownload :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.extract') }}</span>
                  <span
                    v-if="extractComingSoon"
                    class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  >
                    {{ t('nav.soon') }}
                  </span>
                  <ChevronDown
                    v-else
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': extractMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="extractMenuOpen && !extractComingSoon" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="extractMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'extract'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${extractHighlightHeight}px`,
                        transform: `translateY(${extractHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in EXTRACT_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :disabled="!isExtractFeatureAvailable(feature.key)"
                      :aria-selected="feature.key === selectedExtract && activeTool === 'extract'"
                      :data-selected="
                        feature.key === selectedExtract && activeTool === 'extract' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                      :class="
                        feature.key === selectedExtract && activeTool === 'extract'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectExtract(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <span
                        v-if="!isExtractFeatureAvailable(feature.key)"
                        class="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                      >
                        {{ t('extract.localOnly') }}
                      </span>
                      <Check
                        v-else-if="feature.key === selectedExtract && activeTool === 'extract'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 办公辅助下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                  :class="
                    activeTool === 'office'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && officeMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && officeMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="officeMenuOpen"
                  @click="toggleOfficeMenu"
                >
                  <Briefcase :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.office') }}</span>
                  <ChevronDown
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': officeMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="officeMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="officeMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'office'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${officeHighlightHeight}px`,
                        transform: `translateY(${officeHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in OFFICE_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedOffice && activeTool === 'office'"
                      :data-selected="
                        feature.key === selectedOffice && activeTool === 'office' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedOffice && activeTool === 'office'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectOffice(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedOffice && activeTool === 'office'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 数字工具下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                  :class="
                    activeTool === 'digital'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && digitalMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && digitalMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="digitalMenuOpen"
                  @click="toggleDigitalMenu"
                >
                  <Calculator :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.digital') }}</span>
                  <ChevronDown
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': digitalMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="digitalMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="digitalMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'digital'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${digitalHighlightHeight}px`,
                        transform: `translateY(${digitalHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in DIGITAL_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedDigital && activeTool === 'digital'"
                      :data-selected="
                        feature.key === selectedDigital && activeTool === 'digital' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedDigital && activeTool === 'digital'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectDigital(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedDigital && activeTool === 'digital'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 加密工具下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                  :class="
                    activeTool === 'security'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && securityMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && securityMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="securityMenuOpen"
                  @click="toggleSecurityMenu"
                >
                  <Lock :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.security') }}</span>
                  <ChevronDown
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': securityMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="securityMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="securityMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'security'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${securityHighlightHeight}px`,
                        transform: `translateY(${securityHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in SECURITY_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedSecurity && activeTool === 'security'"
                      :data-selected="
                        feature.key === selectedSecurity && activeTool === 'security'
                          ? 'true'
                          : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedSecurity && activeTool === 'security'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectSecurity(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedSecurity && activeTool === 'security'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 单位转换下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                  :class="
                    activeTool === 'unit'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && unitMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && unitMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="unitMenuOpen"
                  @click="toggleUnitMenu"
                >
                  <Ruler :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.unit') }}</span>
                  <ChevronDown
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': unitMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="unitMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="unitMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'unit'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${unitHighlightHeight}px`,
                        transform: `translateY(${unitHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in UNIT_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedUnit && activeTool === 'unit'"
                      :data-selected="
                        feature.key === selectedUnit && activeTool === 'unit' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedUnit && activeTool === 'unit'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectUnit(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedUnit && activeTool === 'unit'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- 开发工具下拉选择 -->
            <div>
              <div class="sticky top-0 z-10 rounded-md bg-white/80 dark:bg-gray-900/80">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                  :class="
                    activeTool === 'dev'
                      ? 'bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
                      : 'bg-transparent text-gray-500 hover:bg-gray-200/70 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-700/90'
                  "
                  :style="{
                    borderBottomLeftRadius: sidebarScrolled && devMenuOpen ? '0' : undefined,
                    borderBottomRightRadius: sidebarScrolled && devMenuOpen ? '0' : undefined,
                  }"
                  aria-haspopup="listbox"
                  :aria-expanded="devMenuOpen"
                  @click="toggleDevMenu"
                >
                  <Code2 :size="18" />
                  <span class="flex-1 truncate">{{ t('nav.dev') }}</span>
                  <ChevronDown
                    :size="16"
                    class="shrink-0 transition-transform duration-200"
                    :class="{ 'rotate-180': devMenuOpen }"
                  />
                </button>
              </div>

              <Transition
                :css="false"
                @before-enter="menuTransition.beforeEnter"
                @enter="menuTransition.enter"
                @before-leave="menuTransition.beforeLeave"
                @leave="menuTransition.leave"
              >
                <div v-if="devMenuOpen" class="overflow-hidden">
                  <div class="h-1"></div>
                  <div
                    ref="devMenuRef"
                    class="relative w-full rounded-lg border border-gray-200 bg-gray-50/60 p-1 dark:border-gray-700 dark:bg-gray-800/60"
                    role="listbox"
                    @keydown="moveListboxFocus"
                  >
                    <div
                      v-if="activeTool === 'dev'"
                      class="pointer-events-none absolute inset-x-1 top-0 rounded-md bg-indigo-50 transition-[transform,height] duration-200 ease-out dark:bg-indigo-950/50"
                      :style="{
                        height: `${devHighlightHeight}px`,
                        transform: `translateY(${devHighlightTop}px)`,
                      }"
                    ></div>
                    <button
                      v-for="feature in DEV_FEATURES"
                      :key="feature.key"
                      type="button"
                      role="option"
                      :aria-selected="feature.key === selectedDev && activeTool === 'dev'"
                      :data-selected="
                        feature.key === selectedDev && activeTool === 'dev' ? 'true' : undefined
                      "
                      class="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors"
                      :class="
                        feature.key === selectedDev && activeTool === 'dev'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700'
                      "
                      @click="selectDev(feature.key)"
                    >
                      <component :is="feature.icon" :size="18" />
                      <span class="flex-1 truncate">{{ t(feature.labelKey) }}</span>
                      <Check
                        v-if="feature.key === selectedDev && activeTool === 'dev'"
                        :size="14"
                        class="shrink-0"
                      />
                    </button>
                  </div>
                </div>
              </Transition>
            </div>
            </div>
            <button
              type="button"
              class="mt-2 flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-gray-200 bg-white/40 px-2.5 py-2 text-xs font-medium text-gray-500 transition hover:bg-gray-200/70 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-900/80 dark:text-gray-400 dark:hover:bg-gray-700/90 dark:hover:text-gray-200"
              @click="sponsorOpen = true"
            >
              <Heart :size="18" />
              {{ t('nav.sponsor') }}
            </button>
          </div>
        </div>
      </Transition>

      <!-- 主区域 -->
      <div class="flex min-w-0 flex-1 flex-col">
        <main class="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 pt-[5px] pb-5 sm:px-6 lg:px-8">
          <FeatureHeader
            v-if="activeModuleHeader"
            :icon="activeModuleHeader.icon"
            :title="activeModuleHeader.title"
          />
          <StitchTool v-show="activeTool === 'stitch'" ref="stitchRef" />
          <GifTool v-show="activeTool === 'gif'" ref="gifRef" />
          <GifCropTool v-show="activeTool === 'gifCrop'" ref="gifCropRef" />
          <SvgToPngTool v-show="activeTool === 'svgToPng'" ref="svgToPngRef" />
          <AiCutoutTool v-show="activeTool === 'aiCutout'" ref="aiCutoutRef" />
          <IdPhotoTool v-show="activeTool === 'idPhoto'" ref="idPhotoRef" />
          <AiUpscaleTool v-show="activeTool === 'aiUpscale'" ref="aiUpscaleRef" />
          <ImageCropTool v-show="activeTool === 'imageCrop'" ref="imageCropRef" />
          <ImagePrivacyTool v-show="activeTool === 'imagePrivacy'" ref="imagePrivacyRef" />
          <InpaintTool v-show="activeTool === 'inpaint'" ref="inpaintRef" />
          <LongImageSplitTool v-show="activeTool === 'longSplit'" ref="longSplitRef" />
          <PdfTool v-show="activeTool === 'doc' && isPdfDoc && selectedDoc !== 'pdfOcr' && !isPdfExtra && !isPdfSignature && !isPdfImages" ref="pdfRef" :feature="selectedDoc" />
          <PdfOcrTool v-show="activeTool === 'doc' && selectedDoc === 'pdfOcr'" ref="pdfOcrRef" />
          <PdfExtraTool v-show="activeTool === 'doc' && isPdfExtra" ref="pdfExtraRef" :feature="selectedDoc" />
          <PdfSignatureTool v-show="activeTool === 'doc' && isPdfSignature" ref="pdfSignatureRef" />
          <PdfImagesTool v-show="activeTool === 'doc' && isPdfImages" ref="pdfImagesRef" />
          <ExcelTool v-show="activeTool === 'doc' && isExcelDoc" ref="excelRef" :feature="selectedDoc" />
          <DocConvertTool
            v-show="activeTool === 'convert'"
            ref="convertRef"
            :feature="selectedConvert"
          />
          <VideoTool
            v-show="activeTool === 'video' && !isLosslessVideo && !isStandaloneVideo"
            ref="videoRef"
            :feature="selectedVideo"
          />
          <VideoLosslessTool
            v-show="activeTool === 'video' && isLosslessVideo"
            ref="videoLosslessRef"
            :feature="selectedVideo"
          />
          <VideoFramesTool
            v-show="activeTool === 'video' && selectedVideo === 'frames'"
            ref="videoFramesRef"
          />
          <GifToVideoTool
            v-show="activeTool === 'video' && selectedVideo === 'gifToVideo'"
            ref="gifToVideoRef"
          />
          <SubtitleTool
            v-show="activeTool === 'video' && selectedVideo === 'subtitle'"
            ref="subtitleRef"
          />
          <SubtitleEditorTool
            v-show="activeTool === 'video' && selectedVideo === 'subtitleEditor'"
            ref="subtitleEditorRef"
          />
          <AudioConvertTool v-show="activeTool === 'audio' && selectedAudio === 'format'" />
          <AudioTrimTool v-show="activeTool === 'audio' && selectedAudio === 'trim'" />
          <AudioMergeTool v-show="activeTool === 'audio' && selectedAudio === 'merge'" />
          <AudioVolumeTool v-show="activeTool === 'audio' && selectedAudio === 'volume'" />
          <AudioSpeedPitchTool v-show="activeTool === 'audio' && selectedAudio === 'speed'" />
          <AudioDenoiseTool v-show="activeTool === 'audio' && selectedAudio === 'denoise'" />
          <AudioReverseTool v-show="activeTool === 'audio' && selectedAudio === 'reverse'" />
          <AudioCompressTool v-show="activeTool === 'audio' && selectedAudio === 'compress'" />
          <AudioLoudnessTool
            ref="audioLoudnessRef"
            v-show="activeTool === 'audio' && selectedAudio === 'loudness'"
          />
          <AudioTagsTool
            ref="audioTagsRef"
            v-show="activeTool === 'audio' && selectedAudio === 'tags'"
          />
          <AudioTranscribeTool
            ref="audioTranscribeRef"
            v-show="activeTool === 'audio' && selectedAudio === 'transcribe'"
          />
          <VideoExtractTool v-show="activeTool === 'extract'" :feature="selectedExtract" />
          <OfficeTool v-show="activeTool === 'office'" ref="officeRef" :feature="selectedOffice" />
          <DigitalTool v-show="activeTool === 'digital'" ref="digitalRef" :feature="selectedDigital" />
          <SecurityTool
            v-show="activeTool === 'security'"
            ref="securityRef"
            :feature="selectedSecurity"
          />
          <UnitsTool v-show="activeTool === 'unit'" :feature="selectedUnit" />
          <DevTool v-show="activeTool === 'dev'" ref="devRef" :feature="selectedDev" />
          <template
            v-if="
              activeTool !== 'stitch' &&
              activeTool !== 'gif' &&
              activeTool !== 'audio' &&
              activeTool !== 'video' &&
              activeTool !== 'gifCrop' &&
              activeTool !== 'svgToPng' &&
              activeTool !== 'aiCutout' &&
              activeTool !== 'idPhoto' &&
              activeTool !== 'aiUpscale' &&
              activeTool !== 'imageCrop' &&
              activeTool !== 'imagePrivacy' &&
              activeTool !== 'inpaint' &&
              activeTool !== 'longSplit' &&
              activeTool !== 'doc' &&
              activeTool !== 'convert' &&
              activeTool !== 'extract' &&
              activeTool !== 'office' &&
              activeTool !== 'digital' &&
              activeTool !== 'security' &&
              activeTool !== 'unit' &&
              activeTool !== 'dev'
            "
          >
          <!-- 上传区 -->
          <DropZone @files="onFiles" />

          <!-- 参数面板：按当前工具切换 -->
          <ImageSettings
            v-if="activeTool === 'image'"
            :settings="settings"
            :disabled="isRunning"
            @update="onUpdateSettings"
          />
          <div
            v-else-if="activeTool === 'watermark'"
            class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <WatermarkSettings
              :settings="settings"
              :watermark-image-url="watermarkImageUrl"
              :disabled="isRunning"
              @update="onUpdateWatermark"
              @upload-watermark="onUploadWatermark"
              @clear-watermark-image="clearWatermarkImage"
            />
            <WatermarkPreview
              :watermark="settings.watermark"
              :image-url="watermarkPreviewUrl"
              :watermark-image-url="watermarkImageUrl"
            />
          </div>
          <div
            v-else-if="activeTool === 'color'"
            class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <ColorSettings
              :settings="settings"
              :disabled="isRunning"
              :image-url="colorPreviewUrl"
              @update="onUpdateColor"
            />
            <ColorPreview :color="settings.color" :image-url="colorPreviewUrl" />
          </div>
          <div
            v-else-if="activeTool === 'preset'"
            class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <PresetSettings :settings="settings" :disabled="isRunning" @update="onUpdatePreset" />
            <PresetPreview :frame="settings.preset" :image-url="presetPreviewUrl" />
          </div>
          <GridSettings v-else-if="activeTool === 'grid'" />
          <div
            v-else-if="activeTool === 'restore'"
            class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
          >
            <RestoreSettings
              :settings="settings"
              :disabled="isRunning"
              :has-image="restoreHasImage"
              :image-url="restorePreviewUrl"
              @update="onUpdateRestore"
            />
            <RestorePreview :restore="settings.restore" :image-url="restorePreviewUrl" />
          </div>
          <div v-else class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <CutoutSettings :settings="settings" :disabled="isRunning" @update="onUpdateCutout" />
            <CutoutPreview :cutout="settings.cutout" :image-url="cutoutPreviewUrl" />
          </div>

          <!-- 工具栏 + 任务列表 / 空状态（交叉淡化切换） -->
          <Transition
            mode="out-in"
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0"
            enter-to-class="opacity-100"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100"
            leave-to-class="opacity-0"
          >
            <div v-if="tasks.length" key="tasks" class="space-y-5">
              <Toolbar
                :stats="stats"
                :is-running="isRunning"
                :is-zipping="isZipping"
                :handoff="queueHandoff"
                @process-all="processAll"
                @reprocess-all="reprocessAll"
                @clear="clearAll"
                @download-all="onDownloadAll"
                @cancel="cancelProcessing"
              />
              <TaskList
                :tasks="tasks"
                :disabled="isRunning"
                :handoff-source="queueHandoffSource"
                @remove="removeTask"
                @retry="processTask"
                @download="onDownload"
                @preview="openPreview"
              />
            </div>

          </Transition>
          </template>
        </main>

        <!-- 页脚说明（与侧边栏底部对齐） -->
        <footer class="text-center">
          <span
            class="font-brand bg-gradient-to-r from-indigo-600 to-slate-700 bg-clip-text text-base text-transparent dark:from-indigo-400 dark:to-slate-300"
          >
            {{ t('footer') }}
          </span>
        </footer>
      </div>

      <!-- 右侧对称占位：让主内容在整页居中，且不受侧边栏展开/收起影响 -->
      <div class="mr-3 hidden w-[240px] shrink-0 lg:block" aria-hidden="true"></div>
    </div>

    <!-- 拖拽导入提示遮罩 -->
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isDragOver"
        class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-600/10"
      >
        <div
          class="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-indigo-400 bg-white/90 px-12 py-8 shadow-xl dark:border-indigo-500 dark:bg-gray-900/90"
        >
          <ImagePlus :size="40" class="text-indigo-500 dark:text-indigo-400" />
          <p class="text-sm font-medium text-indigo-600 dark:text-indigo-300">
            {{ t('drag.hint') }}
          </p>
        </div>
      </div>
    </Transition>

    <!-- 返回顶部（右下角） -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <button
        v-if="showBackToTop"
        type="button"
        class="fixed bottom-6 right-6 z-40 rounded-full border border-gray-200 bg-white p-2.5 text-gray-500 shadow-lg transition hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
        :title="t('backToTop')"
        :aria-label="t('backToTop')"
        @click="backToTop"
      >
        <ArrowUp :size="18" />
      </button>
    </Transition>

    <!-- Toast 提示 -->
    <Transition
      enter-active-class="transition ease-out duration-200"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition ease-in duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg"
        :class="
          toast.type === 'error'
            ? 'bg-red-600 text-white'
            : 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
        "
      >
        {{ toast.text }}
      </div>
    </Transition>

    <!-- 图片预览 -->
    <ImagePreview :task="previewTask" @close="closePreview" />

    <!-- 全局工具搜索 -->
    <CommandPalette :open="paletteOpen" @close="paletteOpen = false" @select="openToolEntry" />

    <!-- 建议反馈 -->
    <FeedbackDialog :open="feedbackOpen" @close="feedbackOpen = false" />

    <!-- 赞助支持 -->
    <SponsorDialog :open="sponsorOpen" @close="sponsorOpen = false" />
  </div>
</template>
