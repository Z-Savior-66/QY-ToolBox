<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Component } from 'vue'
import {
  ArrowRight,
  Check,
  FileText,
  Film,
  Github,
  Image as ImageIcon,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  WifiOff,
  Wrench,
  X,
} from 'lucide-vue-next'
import heroShot from '@/assets/site/hero.jpg'
import imageShot from '@/assets/site/image.jpg'
import docShot from '@/assets/site/doc.jpg'
import videoShot from '@/assets/site/video.jpg'
import { useReveal } from './useReveal'

const THEME_KEY = 'qingyan-toolbox:theme'
const LOCALE_KEY = 'qingyan-toolbox:locale'
const REPO_URL = 'https://github.com/Z-Savior-66/QY-ToolBox'
const APP_URL = 'app/'

type Locale = 'zh' | 'en'

const locale = ref<Locale>('zh')
const dark = ref(false)
const openFaq = ref(0)

const toolIcons: Component[] = [ImageIcon, FileText, Film, Wrench]

const copy = {
  zh: {
    navScreens: '界面',
    navTools: '工具',
    navWhy: '优势',
    navFaq: '问答',
    heroTitle: '文件处理，留在本机',
    heroDesc:
      '图片、文档、音视频工具集，全部在浏览器内运行。文件不离开设备，不上传、不留存。',
    heroCta: '开始使用',
    heroMore: '看看能做什么',
    facts: ['100% 本地处理', '无需注册', '无广告无水印', '可离线使用'],
    screensTitle: '一个工具箱，覆盖日常处理',
    screensDesc: '从图片压缩到 PDF 合并，再到视频转 GIF，打开就能用。',
    screens: [
      {
        src: imageShot,
        name: '图片处理',
        note: '压缩、裁剪、调色与抠图',
        href: 'app/#/tool/image/preset',
        alt: '清砚工具箱图片处理界面',
      },
      {
        src: docShot,
        name: '文档处理',
        note: 'PDF 与 Office 文件的转换和整理',
        href: 'app/#/tool/doc/pdfMerge',
        alt: '清砚工具箱文档处理界面',
      },
      {
        src: videoShot,
        name: '音视频处理',
        note: '格式转换、裁剪、抽帧与 GIF 导出',
        href: 'app/#/tool/video/toGif',
        alt: '清砚工具箱视频处理界面',
      },
    ],
    toolsTitle: '常用处理，都在这里',
    toolsDesc: '截图只是开始。图片、PDF、Office、音视频与开发小工具，按场景归好类。',
    toolsMore: '打开完整工具箱',
    tools: [
      {
        title: '图片处理',
        desc: '压缩、裁剪、抠图与放大',
        items: [
          { name: '常用尺寸', href: 'app/#/tool/image/preset' },
          { name: '自由裁剪', href: 'app/#/tool/image/imageCrop' },
          { name: '本地抠图', href: 'app/#/tool/image/cutout' },
          { name: 'AI 主体抠图', href: 'app/#/tool/image/aiCutout' },
          { name: 'AI 高清放大', href: 'app/#/tool/image/aiUpscale' },
        ],
      },
      {
        title: 'PDF 与文档',
        desc: '合并、拆分、压缩与格式互转',
        items: [
          { name: 'PDF 合并', href: 'app/#/tool/doc/pdfMerge' },
          { name: 'PDF 拆分', href: 'app/#/tool/doc/pdfSplit' },
          { name: 'PDF 压缩', href: 'app/#/tool/doc/pdfCompress' },
          { name: 'PDF OCR 识别', href: 'app/#/tool/doc/pdfOcr' },
          { name: 'PDF 转 Word', href: 'app/#/tool/convert/pdfToWord' },
        ],
      },
      {
        title: '音视频',
        desc: '转换、压缩、剪辑与导出',
        items: [
          { name: '格式转换', href: 'app/#/tool/video/format' },
          { name: '视频压缩', href: 'app/#/tool/video/compress' },
          { name: '视频裁剪', href: 'app/#/tool/video/trim' },
          { name: '视频转 GIF', href: 'app/#/tool/video/toGif' },
          { name: '提取音频', href: 'app/#/tool/video/extractAudio' },
        ],
      },
      {
        title: '办公与开发',
        desc: '二维码、文本与开发辅助',
        items: [
          { name: '二维码生成', href: 'app/#/tool/office/qrGenerate' },
          { name: '文本对比', href: 'app/#/tool/office/textDiff' },
          { name: 'JWT 解析', href: 'app/#/tool/dev/jwt' },
          { name: '正则测试', href: 'app/#/tool/dev/regex' },
          { name: '时间戳转换', href: 'app/#/tool/digital/timestamp' },
        ],
      },
    ],
    whyTitle: '为什么是清砚',
    why: [
      {
        icon: ShieldCheck,
        title: '文件不出设备',
        desc: '处理全部在浏览器内完成，没有上传，也没有云端留存。',
      },
      {
        icon: WifiOff,
        title: '断网也能用',
        desc: '安装为本地应用后，常用工具离线照常打开。',
      },
      {
        icon: Sparkles,
        title: '导出干净',
        desc: '没有广告、水印和次数限制，结果只属于你。',
      },
      {
        icon: Layers,
        title: '覆盖日常',
        desc: '图片、文档、音视频和开发小工具集中在一处。',
      },
    ],
    compareTitle: '同一件事，两种做法',
    compareOld: '一般在线工具',
    compareNew: '清砚工具箱',
    compare: [
      { old: '文件先上传到服务器', now: '文件始终留在你的设备' },
      { old: '排队等待服务器处理', now: '打开即处理，本地完成' },
      { old: '注册、登录、看广告', now: '无需注册，没有广告' },
      { old: '水印、次数或文件大小限制', now: '无水印、无次数限制' },
    ],
    howTitle: '三步，处理完一个文件',
    howDesc: '没有上传进度条，也没有排队等待。',
    steps: [
      { title: '选一个工具', desc: '从常用处理里挑一个，或按 Ctrl+F 直接搜索。' },
      { title: '把文件拖进来', desc: '支持拖拽、粘贴和批量选择，常用格式自动识别。' },
      { title: '在本地处理并导出', desc: '处理在你的浏览器内完成，结果直接下载。' },
    ],
    faqTitle: '常见问题',
    faqs: [
      {
        q: '文件真的不会上传吗？',
        a: '不会。所有处理都在浏览器里完成，图片、PDF、音视频都不经过服务器；断网后仍可继续使用。',
      },
      {
        q: '需要注册、付费或看广告吗？',
        a: '不需要。没有账号体系，也没有次数限制、广告和水印。',
      },
      {
        q: '为什么有些工具第一次打开比较慢？',
        a: 'AI 抠图、OCR、音视频编码等能力在需要时才下载，第一次会花一点时间，之后由浏览器缓存。',
      },
      {
        q: '可以安装到桌面或手机吗？',
        a: '可以。在浏览器菜单中选择「安装应用」或「添加到主屏幕」，之后就能像本地应用一样打开。',
      },
      {
        q: '支持哪些文件格式？',
        a: '常见图片（JPG、PNG、WebP、AVIF、HEIC）、PDF 与 Office 文档、主流音视频格式；各工具页面会标明具体支持范围。',
      },
    ],
    finalTitle: '现在开始，处理第一个文件',
    finalCta: '打开清砚工具箱',
    footer: '本地处理 · 不上传 · 无水印',
    langLabel: '切换语言',
    themeLabel: '切换主题',
  },
  en: {
    navScreens: 'Interface',
    navTools: 'Tools',
    navWhy: 'Why',
    navFaq: 'FAQ',
    heroTitle: 'Your files stay on your machine',
    heroDesc:
      'A toolkit for images, documents, audio and video — all running in your browser. Nothing is uploaded or kept.',
    heroCta: 'Open the toolbox',
    heroMore: 'See what it does',
    facts: ['Runs locally', 'No sign-up', 'No ads or watermarks', 'Works offline'],
    screensTitle: 'Everyday tasks, one toolbox',
    screensDesc: 'From image compression to PDF merging and video-to-GIF, ready when you open it.',
    screens: [
      {
        src: imageShot,
        name: 'Images',
        note: 'Compress, crop, color and cut out',
        href: 'app/#/tool/image/preset',
        alt: 'Image tools in Qingyan Toolbox',
      },
      {
        src: docShot,
        name: 'Documents',
        note: 'Convert and organize PDF and Office files',
        href: 'app/#/tool/doc/pdfMerge',
        alt: 'Document tools in Qingyan Toolbox',
      },
      {
        src: videoShot,
        name: 'Audio & video',
        note: 'Convert, trim, extract frames and GIFs',
        href: 'app/#/tool/video/toGif',
        alt: 'Video tools in Qingyan Toolbox',
      },
    ],
    toolsTitle: 'Everyday processing, covered',
    toolsDesc:
      'The screenshots are only the start — images, PDF, Office, media and developer utilities, grouped by task.',
    toolsMore: 'Open the full toolbox',
    tools: [
      {
        title: 'Images',
        desc: 'Compress, crop, cut out and upscale',
        items: [
          { name: 'Size Presets', href: 'app/#/tool/image/preset' },
          { name: 'Free crop', href: 'app/#/tool/image/imageCrop' },
          { name: 'Local Cutout', href: 'app/#/tool/image/cutout' },
          { name: 'AI cutout', href: 'app/#/tool/image/aiCutout' },
          { name: 'AI upscale', href: 'app/#/tool/image/aiUpscale' },
        ],
      },
      {
        title: 'PDF & documents',
        desc: 'Merge, split, compress and convert',
        items: [
          { name: 'Merge PDF', href: 'app/#/tool/doc/pdfMerge' },
          { name: 'Split PDF', href: 'app/#/tool/doc/pdfSplit' },
          { name: 'Compress PDF', href: 'app/#/tool/doc/pdfCompress' },
          { name: 'PDF OCR', href: 'app/#/tool/doc/pdfOcr' },
          { name: 'PDF to Word', href: 'app/#/tool/convert/pdfToWord' },
        ],
      },
      {
        title: 'Audio & video',
        desc: 'Convert, compress, trim and export',
        items: [
          { name: 'Format conversion', href: 'app/#/tool/video/format' },
          { name: 'Compress', href: 'app/#/tool/video/compress' },
          { name: 'Trim', href: 'app/#/tool/video/trim' },
          { name: 'Video to GIF', href: 'app/#/tool/video/toGif' },
          { name: 'Extract audio', href: 'app/#/tool/video/extractAudio' },
        ],
      },
      {
        title: 'Office & developer',
        desc: 'Codes, text and developer helpers',
        items: [
          { name: 'QR Code Generator', href: 'app/#/tool/office/qrGenerate' },
          { name: 'Text Diff', href: 'app/#/tool/office/textDiff' },
          { name: 'JWT decoder', href: 'app/#/tool/dev/jwt' },
          { name: 'Regex tester', href: 'app/#/tool/dev/regex' },
          { name: 'Timestamp Converter', href: 'app/#/tool/digital/timestamp' },
        ],
      },
    ],
    whyTitle: 'Why Qingyan',
    why: [
      {
        icon: ShieldCheck,
        title: 'Files never leave',
        desc: 'Everything runs in the browser. No uploads, no cloud copies.',
      },
      {
        icon: WifiOff,
        title: 'Works offline',
        desc: 'Installed as an app, the everyday tools open without a connection.',
      },
      {
        icon: Sparkles,
        title: 'Clean output',
        desc: 'No ads, no watermarks, no usage limits.',
      },
      {
        icon: Layers,
        title: 'Broad coverage',
        desc: 'Images, documents, media and small developer utilities in one place.',
      },
    ],
    compareTitle: 'Same task, two approaches',
    compareOld: 'Typical online tools',
    compareNew: 'Qingyan Toolbox',
    compare: [
      { old: 'Your file is uploaded first', now: 'Your file stays on your device' },
      { old: 'Wait in a server queue', now: 'Starts instantly, processed locally' },
      { old: 'Sign up, log in, watch ads', now: 'No account, no ads' },
      { old: 'Watermarks, usage or size limits', now: 'No watermarks, no limits' },
    ],
    howTitle: 'Three steps to a finished file',
    howDesc: 'No upload bar, no waiting in line.',
    steps: [
      { title: 'Pick a tool', desc: 'Choose from the common tasks, or hit Ctrl+F to search.' },
      { title: 'Drop your file in', desc: 'Drag, paste or select several files — common formats are recognized.' },
      { title: 'Process and export', desc: 'Everything runs in your browser, and the result downloads directly.' },
    ],
    faqTitle: 'Frequently asked',
    faqs: [
      {
        q: 'Are my files really never uploaded?',
        a: 'Correct. All processing happens in your browser — images, PDFs, audio and video never reach a server, and the tools still work offline.',
      },
      {
        q: 'Do I need to sign up, pay or watch ads?',
        a: 'No. There are no accounts, no usage limits, no ads and no watermarks.',
      },
      {
        q: 'Why are some tools slow the first time?',
        a: 'Capabilities such as AI cutout, OCR and media encoding are downloaded only when needed. The first run takes a moment, then the browser caches them.',
      },
      {
        q: 'Can I install it on desktop or mobile?',
        a: 'Yes. Choose “Install app” or “Add to Home Screen” from your browser menu, and it opens like a local app.',
      },
      {
        q: 'Which file formats are supported?',
        a: 'Common images (JPG, PNG, WebP, AVIF, HEIC), PDF and Office documents, and mainstream audio and video formats. Each tool page lists its exact support.',
      },
    ],
    finalTitle: 'Start with your first file',
    finalCta: 'Open Qingyan Toolbox',
    footer: 'Local · Private · No watermarks',
    langLabel: 'Switch language',
    themeLabel: 'Switch theme',
  },
} satisfies Record<Locale, unknown>

const t = computed(() => copy[locale.value])

const heroRef = ref<HTMLElement | null>(null)
let parallaxFrame = 0

function onHeroMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = heroRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const mx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
  const my = ((event.clientY - rect.top) / rect.height - 0.5) * 2
  cancelAnimationFrame(parallaxFrame)
  parallaxFrame = requestAnimationFrame(() => {
    el.style.setProperty('--mx', mx.toFixed(3))
    el.style.setProperty('--my', my.toFixed(3))
  })
}

function onHeroLeave() {
  cancelAnimationFrame(parallaxFrame)
  heroRef.value?.style.setProperty('--mx', '0')
  heroRef.value?.style.setProperty('--my', '0')
}

function toggleFaq(index: number) {
  openFaq.value = openFaq.value === index ? -1 : index
}

function toggleTheme() {
  dark.value = !dark.value
  document.documentElement.classList.toggle('dark', dark.value)
  try {
    localStorage.setItem(THEME_KEY, dark.value ? 'dark' : 'light')
  } catch {
    // 隐私模式下忽略
  }
}

function toggleLocale() {
  locale.value = locale.value === 'zh' ? 'en' : 'zh'
  document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en'
  try {
    localStorage.setItem(LOCALE_KEY, locale.value)
  } catch {
    // 隐私模式下忽略
  }
}

useReveal()

onMounted(() => {
  dark.value = document.documentElement.classList.contains('dark')
  try {
    if (localStorage.getItem(LOCALE_KEY) === 'en') locale.value = 'en'
  } catch {
    // 隐私模式下忽略
  }
})

onBeforeUnmount(() => cancelAnimationFrame(parallaxFrame))
</script>

<template>
  <div
    class="min-h-full bg-[#f7f6f2] text-gray-900 selection:bg-indigo-200/60 dark:bg-[#0d1014] dark:text-gray-100"
  >
    <div
      class="aurora pointer-events-none fixed inset-x-0 top-0 h-[560px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(79,70,229,0.10),transparent_70%)] dark:bg-[radial-gradient(60%_60%_at_50%_0%,rgba(99,102,241,0.16),transparent_70%)]"
    ></div>

    <header class="relative">
      <div class="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <a href="./" class="flex items-center gap-3">
          <img
            src="/icons/icon-192.png"
            alt=""
            class="h-9 w-9 rounded-[10px] shadow-sm ring-1 ring-black/5 dark:ring-white/10"
          />
          <span class="font-brand text-2xl leading-none">清砚工具箱</span>
        </a>
        <nav class="flex items-center gap-1 sm:gap-2">
          <a
            href="#screens"
            class="nav-link hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 md:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navScreens }}
          </a>
          <a
            href="#tools"
            class="nav-link hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 md:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navTools }}
          </a>
          <a
            href="#why"
            class="nav-link hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 md:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navWhy }}
          </a>
          <a
            href="#faq"
            class="nav-link hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 md:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navFaq }}
          </a>
          <a
            :href="REPO_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-black/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
            aria-label="GitHub"
          >
            <Github :size="18" />
          </a>
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-black/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
            :aria-label="t.themeLabel"
            @click="toggleTheme"
          >
            <Sun v-if="dark" :size="18" />
            <Moon v-else :size="18" />
          </button>
          <button
            type="button"
            class="inline-flex h-9 items-center justify-center rounded-full px-2.5 text-xs font-semibold text-gray-500 transition hover:bg-black/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
            :aria-label="t.langLabel"
            @click="toggleLocale"
          >
            {{ locale === 'zh' ? 'EN' : '中' }}
          </button>
        </nav>
      </div>
    </header>

    <main class="relative">
      <section
        ref="heroRef"
        class="mx-auto max-w-6xl px-5 pt-10 pb-16 sm:px-8 lg:pt-16 lg:pb-24"
        @pointermove="onHeroMove"
        @pointerleave="onHeroLeave"
      >
        <div class="grid items-center gap-12 lg:grid-cols-[1.02fr_1.1fr] lg:gap-14">
          <div>
            <h1
              class="hero-rise max-w-xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-[56px] lg:leading-[1.08]"
              style="--rise-delay: 40ms"
            >
              {{ t.heroTitle }}
            </h1>
            <p
              class="hero-rise mt-6 max-w-lg text-pretty text-base leading-7 text-gray-600 sm:text-lg dark:text-gray-400"
              style="--rise-delay: 140ms"
            >
              {{ t.heroDesc }}
            </p>
            <div class="hero-rise mt-9 flex flex-wrap items-center gap-3" style="--rise-delay: 220ms">
              <a
                :href="APP_URL"
                class="group inline-flex h-12 items-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-medium text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700"
              >
                {{ t.heroCta }}
                <ArrowRight
                  :size="16"
                  class="transition-transform duration-300 group-hover:translate-x-1"
                />
              </a>
              <a
                href="#screens"
                class="inline-flex h-12 items-center rounded-full px-5 text-sm font-medium text-gray-700 transition hover:bg-black/5 dark:text-gray-300 dark:hover:bg-white/10"
              >
                {{ t.heroMore }}
              </a>
            </div>
            <ul
              class="hero-rise mt-10 flex flex-wrap gap-x-6 gap-y-2 text-xs text-gray-500 dark:text-gray-400"
              style="--rise-delay: 300ms"
            >
              <li v-for="(fact, i) in t.facts" :key="i" class="flex items-center gap-2">
                <span class="h-1 w-1 rounded-full bg-indigo-500"></span>
                {{ fact }}
              </li>
            </ul>
          </div>

          <div class="hero-parallax">
            <a
              :href="APP_URL"
              class="hero-rise group relative block rounded-2xl border border-black/10 bg-white p-2 shadow-2xl shadow-gray-900/10 transition hover:-translate-y-0.5 hover:shadow-gray-900/15 dark:border-white/10 dark:bg-white/5 dark:shadow-black/40"
              style="--rise-delay: 220ms"
            >
              <div class="flex items-center gap-1.5 px-2.5 py-2">
                <span class="h-2 w-2 rounded-full bg-[#f0b9b3]"></span>
                <span class="h-2 w-2 rounded-full bg-[#f2d8a2]"></span>
                <span class="h-2 w-2 rounded-full bg-[#b8d8bb]"></span>
                <span class="ml-3 truncate text-[11px] text-gray-400 dark:text-gray-500">
                  z-savior-66.github.io/QY-ToolBox/app/
                </span>
              </div>
              <img
                :src="heroShot"
                :alt="t.screens[0].alt"
                class="w-full rounded-xl border border-black/5 dark:border-white/10"
                loading="eager"
              />
            </a>
          </div>
        </div>
      </section>

      <section id="screens" class="mx-auto max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 lg:py-24">
        <div class="max-w-2xl" data-reveal>
          <h2 class="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {{ t.screensTitle }}
          </h2>
          <p class="mt-4 text-pretty text-base leading-7 text-gray-600 dark:text-gray-400">
            {{ t.screensDesc }}
          </p>
        </div>

        <div class="mt-12 grid gap-6 md:grid-cols-3">
          <a
            v-for="(screen, i) in t.screens"
            :key="screen.href"
            data-reveal
            :style="{ '--reveal-delay': i * 80 + 'ms' }"
            :href="screen.href"
            class="group overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-gray-900/10 dark:border-white/10 dark:bg-white/5 dark:hover:shadow-black/40"
          >
            <div class="overflow-hidden border-b border-black/5 dark:border-white/10">
              <img
                :src="screen.src"
                :alt="screen.alt"
                class="aspect-[16/10] w-full object-cover object-left-top transition duration-500 group-hover:scale-[1.02]"
                loading="lazy"
              />
            </div>
            <div class="flex items-start justify-between gap-3 p-5">
              <div>
                <p class="text-sm font-semibold">{{ screen.name }}</p>
                <p class="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
                  {{ screen.note }}
                </p>
              </div>
              <ArrowRight
                :size="16"
                class="mt-1 shrink-0 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600 dark:text-gray-500 dark:group-hover:text-indigo-400"
              />
            </div>
          </a>
        </div>
      </section>

      <section id="tools" class="mx-auto max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 lg:py-24">
        <div class="flex items-end justify-between gap-8" data-reveal>
          <div class="max-w-2xl">
            <h2 class="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {{ t.toolsTitle }}
            </h2>
            <p class="mt-4 text-pretty text-base leading-7 text-gray-600 dark:text-gray-400">
              {{ t.toolsDesc }}
            </p>
          </div>
          <a
            :href="APP_URL"
            class="group hidden shrink-0 items-center gap-1.5 pb-1 text-sm font-medium text-indigo-600 sm:inline-flex dark:text-indigo-400"
          >
            {{ t.toolsMore }}
            <ArrowRight
              :size="15"
              class="transition-transform duration-300 group-hover:translate-x-1"
            />
          </a>
        </div>

        <div class="mt-12 grid gap-5 md:grid-cols-2">
          <div
            v-for="(group, i) in t.tools"
            :key="i"
            data-reveal
            :style="{ '--reveal-delay': i * 80 + 'ms' }"
            class="rounded-2xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/[0.03]"
          >
            <div class="flex items-center gap-3.5">
              <span
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
              >
                <component :is="toolIcons[i]" :size="20" />
              </span>
              <div>
                <p class="text-sm font-semibold">{{ group.title }}</p>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ group.desc }}</p>
              </div>
            </div>
            <div class="mt-5 flex flex-wrap gap-2">
              <a
                v-for="item in group.items"
                :key="item.href"
                :href="item.href"
                class="rounded-full border border-black/10 px-3 py-1.5 text-xs text-gray-600 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-white/10 dark:text-gray-400 dark:hover:border-indigo-500/40 dark:hover:text-indigo-400"
              >
                {{ item.name }}
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        id="why"
        class="scroll-mt-8 border-y border-black/5 bg-white/60 dark:border-white/5 dark:bg-white/[0.03]"
      >
        <div class="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <div data-reveal>
            <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t.whyTitle }}</h2>
          </div>
          <div class="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            <div
              v-for="(item, i) in t.why"
              :key="i"
              data-reveal
              :style="{ '--reveal-delay': i * 70 + 'ms' }"
              class="group flex gap-4"
            >
              <span
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105 dark:bg-indigo-500/10 dark:text-indigo-400"
              >
                <component :is="item.icon" :size="20" />
              </span>
              <div>
                <p class="text-sm font-semibold">{{ item.title }}</p>
                <p class="mt-1.5 max-w-sm text-sm leading-6 text-gray-600 dark:text-gray-400">
                  {{ item.desc }}
                </p>
              </div>
            </div>
          </div>

          <div class="mt-16" data-reveal>
            <h3 class="text-xl font-semibold tracking-tight sm:text-2xl">{{ t.compareTitle }}</h3>
            <div class="mt-6 grid gap-4 md:grid-cols-2">
              <div
                class="rounded-2xl border border-black/10 bg-[#f2f1ec] p-6 dark:border-white/10 dark:bg-white/[0.02]"
              >
                <p class="text-sm font-semibold text-gray-500 dark:text-gray-400">
                  {{ t.compareOld }}
                </p>
                <ul class="mt-5 space-y-3.5">
                  <li
                    v-for="(row, i) in t.compare"
                    :key="i"
                    class="flex items-start gap-3 text-sm leading-6 text-gray-500 dark:text-gray-400"
                  >
                    <X :size="16" class="mt-1 shrink-0 text-gray-400 dark:text-gray-600" />
                    {{ row.old }}
                  </li>
                </ul>
              </div>
              <div
                class="rounded-2xl border border-indigo-200/70 bg-indigo-50/70 p-6 dark:border-indigo-500/30 dark:bg-indigo-500/[0.08]"
              >
                <p class="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                  {{ t.compareNew }}
                </p>
                <ul class="mt-5 space-y-3.5">
                  <li
                    v-for="(row, i) in t.compare"
                    :key="i"
                    class="flex items-start gap-3 text-sm leading-6 text-gray-700 dark:text-gray-300"
                  >
                    <Check :size="16" class="mt-1 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    {{ row.now }}
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <div class="max-w-2xl" data-reveal>
          <h2 class="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {{ t.howTitle }}
          </h2>
          <p class="mt-4 text-pretty text-base leading-7 text-gray-600 dark:text-gray-400">
            {{ t.howDesc }}
          </p>
        </div>

        <ol class="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          <li
            v-for="(step, i) in t.steps"
            :key="i"
            data-reveal
            :style="{ '--reveal-delay': i * 90 + 'ms' }"
            class="border-t border-black/10 pt-5 dark:border-white/10"
          >
            <span class="text-xs font-medium tracking-widest text-indigo-600 dark:text-indigo-400">
              0{{ i + 1 }}
            </span>
            <h3 class="mt-3 text-base font-semibold">{{ step.title }}</h3>
            <p class="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">{{ step.desc }}</p>
          </li>
        </ol>
      </section>

      <section
        id="faq"
        class="scroll-mt-8 border-y border-black/5 bg-white/60 dark:border-white/5 dark:bg-white/[0.03]"
      >
        <div class="mx-auto max-w-3xl px-5 py-16 sm:px-8 lg:py-24">
          <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl" data-reveal>
            {{ t.faqTitle }}
          </h2>
          <div class="mt-10">
            <div
              v-for="(faq, i) in t.faqs"
              :key="i"
              data-reveal
              :style="{ '--reveal-delay': i * 60 + 'ms' }"
              class="border-t border-black/10 last:border-b dark:border-white/10"
            >
              <button
                :id="`faq-question-${i}`"
                type="button"
                class="no-press-scale flex w-full items-center justify-between gap-6 py-5 text-left"
                :aria-expanded="openFaq === i"
                :aria-controls="`faq-panel-${i}`"
                @click="toggleFaq(i)"
              >
                <span class="text-sm font-medium sm:text-base">{{ faq.q }}</span>
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/10 text-gray-500 transition-colors dark:border-white/15 dark:text-gray-400"
                >
                  <span
                    class="relative block h-3 w-3 transition-transform duration-300"
                    :class="openFaq === i ? 'rotate-45' : ''"
                  >
                    <span
                      class="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-current"
                    ></span>
                    <span
                      class="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-current"
                    ></span>
                  </span>
                </span>
              </button>
              <div
                :id="`faq-panel-${i}`"
                role="region"
                :aria-labelledby="`faq-question-${i}`"
                class="grid transition-[grid-template-rows] duration-300 ease-out"
                :class="openFaq === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
              >
                <div class="overflow-hidden">
                  <p class="pb-5 text-sm leading-6 text-gray-600 dark:text-gray-400">
                    {{ faq.a }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <div
          data-reveal
          class="relative overflow-hidden rounded-3xl bg-[#141a24] px-8 py-14 text-center shadow-xl shadow-gray-900/20 sm:px-14 sm:py-16"
        >
          <div
            class="cta-glow pointer-events-none absolute inset-0 bg-[radial-gradient(70%_120%_at_50%_-10%,rgba(99,102,241,0.35),transparent_60%)]"
          ></div>
          <h2
            class="relative text-balance text-2xl font-semibold tracking-tight text-white sm:text-3xl lg:text-4xl"
          >
            {{ t.finalTitle }}
          </h2>
          <a
            :href="APP_URL"
            class="group relative mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-gray-900 transition hover:bg-gray-100"
          >
            {{ t.finalCta }}
            <ArrowRight
              :size="16"
              class="transition-transform duration-300 group-hover:translate-x-1"
            />
          </a>
        </div>
      </section>
    </main>

    <footer class="relative border-t border-black/5 dark:border-white/5">
      <div
        class="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:text-gray-400"
      >
        <p>© 2026 清砚工具箱 · {{ t.footer }}</p>
        <a
          :href="REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 transition hover:text-gray-900 dark:hover:text-gray-100"
        >
          <Github :size="14" />
          GitHub
        </a>
      </div>
    </footer>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  :global(html) {
    scroll-behavior: smooth;
  }
}

.hero-rise {
  animation: hero-rise 800ms cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--rise-delay, 0ms);
}

@keyframes hero-rise {
  from {
    opacity: 0;
    transform: translate3d(0, 18px, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.hero-parallax {
  transform: translate3d(calc(var(--mx, 0) * 10px), calc(var(--my, 0) * 8px), 0);
  transition: transform 350ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

[data-reveal] {
  opacity: 0;
  transform: translate3d(0, 26px, 0);
  transition:
    opacity 700ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 700ms cubic-bezier(0.22, 1, 0.36, 1),
    translate 200ms ease,
    box-shadow 300ms ease;
  transition-delay: var(--reveal-delay, 0ms), var(--reveal-delay, 0ms), 0ms, 0ms;
  will-change: opacity, transform;
}

[data-reveal].is-visible {
  opacity: 1;
  transform: none;
}

.nav-link {
  position: relative;
}

.nav-link::after {
  position: absolute;
  right: 0.75rem;
  bottom: 0.3rem;
  left: 0.75rem;
  height: 1px;
  content: '';
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-link:hover::after {
  transform: scaleX(1);
}

.aurora {
  animation: aurora-drift 22s ease-in-out infinite alternate;
}

@keyframes aurora-drift {
  from {
    transform: translate3d(-1.5%, -0.5%, 0) scale(1);
  }
  to {
    transform: translate3d(1.5%, 1%, 0) scale(1.06);
  }
}

.cta-glow {
  transform-origin: 50% 0;
  animation: cta-glow 9s ease-in-out infinite alternate;
}

@keyframes cta-glow {
  from {
    opacity: 0.75;
    transform: scale(1);
  }
  to {
    opacity: 1;
    transform: scale(1.12);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-rise,
  .aurora,
  .cta-glow {
    animation: none;
  }

  .hero-parallax {
    transform: none;
    transition: none;
  }

  [data-reveal] {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
