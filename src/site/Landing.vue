<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ArrowRight,
  Github,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-vue-next'
import heroShot from '@/assets/site/hero.jpg'
import imageShot from '@/assets/site/image.jpg'
import docShot from '@/assets/site/doc.jpg'
import videoShot from '@/assets/site/video.jpg'

const THEME_KEY = 'qingyan-toolbox:theme'
const LOCALE_KEY = 'qingyan-toolbox:locale'
const REPO_URL = 'https://github.com/Z-Savior-66/QY-ToolBox'
const APP_URL = 'app/'

type Locale = 'zh' | 'en'

const locale = ref<Locale>('zh')
const dark = ref(false)

const copy = {
  zh: {
    navScreens: '界面',
    navWhy: '优势',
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
    finalTitle: '现在开始，处理第一个文件',
    finalCta: '打开清砚工具箱',
    footer: '本地处理 · 不上传 · 无水印',
    langLabel: '切换语言',
    themeLabel: '切换主题',
  },
  en: {
    navScreens: 'Interface',
    navWhy: 'Why',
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
    finalTitle: 'Start with your first file',
    finalCta: 'Open Qingyan Toolbox',
    footer: 'Local · Private · No watermarks',
    langLabel: 'Switch language',
    themeLabel: 'Switch theme',
  },
} satisfies Record<Locale, unknown>

const t = computed(() => copy[locale.value])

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

onMounted(() => {
  dark.value = document.documentElement.classList.contains('dark')
  try {
    if (localStorage.getItem(LOCALE_KEY) === 'en') locale.value = 'en'
  } catch {
    // 隐私模式下忽略
  }
})
</script>

<template>
  <div
    class="min-h-full bg-[#f7f6f2] text-gray-900 selection:bg-indigo-200/60 dark:bg-[#0d1014] dark:text-gray-100"
  >
    <div
      class="pointer-events-none fixed inset-x-0 top-0 h-[560px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(79,70,229,0.10),transparent_70%)] dark:bg-[radial-gradient(60%_60%_at_50%_0%,rgba(99,102,241,0.16),transparent_70%)]"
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
            class="hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 sm:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navScreens }}
          </a>
          <a
            href="#why"
            class="hidden rounded-md px-3 py-2 text-sm text-gray-600 transition hover:text-gray-900 sm:block dark:text-gray-400 dark:hover:text-gray-100"
          >
            {{ t.navWhy }}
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
      <section class="mx-auto max-w-6xl px-5 pt-10 pb-16 sm:px-8 lg:pt-16 lg:pb-24">
        <div class="grid items-center gap-12 lg:grid-cols-[1.02fr_1.1fr] lg:gap-14">
          <div>
            <h1
              class="max-w-xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-[56px] lg:leading-[1.08]"
            >
              {{ t.heroTitle }}
            </h1>
            <p class="mt-6 max-w-lg text-pretty text-base leading-7 text-gray-600 sm:text-lg dark:text-gray-400">
              {{ t.heroDesc }}
            </p>
            <div class="mt-9 flex flex-wrap items-center gap-3">
              <a
                :href="APP_URL"
                class="inline-flex h-12 items-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-medium text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700"
              >
                {{ t.heroCta }}
                <ArrowRight :size="16" />
              </a>
              <a
                href="#screens"
                class="inline-flex h-12 items-center rounded-full px-5 text-sm font-medium text-gray-700 transition hover:bg-black/5 dark:text-gray-300 dark:hover:bg-white/10"
              >
                {{ t.heroMore }}
              </a>
            </div>
            <ul class="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-xs text-gray-500 dark:text-gray-400">
              <li v-for="fact in t.facts" :key="fact" class="flex items-center gap-2">
                <span class="h-1 w-1 rounded-full bg-indigo-500"></span>
                {{ fact }}
              </li>
            </ul>
          </div>

          <a
            :href="APP_URL"
            class="group relative block rounded-2xl border border-black/10 bg-white p-2 shadow-2xl shadow-gray-900/10 transition hover:-translate-y-0.5 hover:shadow-gray-900/15 dark:border-white/10 dark:bg-white/5 dark:shadow-black/40"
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
      </section>

      <section id="screens" class="mx-auto max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 lg:py-24">
        <div class="max-w-2xl">
          <h2 class="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {{ t.screensTitle }}
          </h2>
          <p class="mt-4 text-pretty text-base leading-7 text-gray-600 dark:text-gray-400">
            {{ t.screensDesc }}
          </p>
        </div>

        <div class="mt-12 grid gap-6 md:grid-cols-3">
          <a
            v-for="screen in t.screens"
            :key="screen.name"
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

      <section id="why" class="scroll-mt-8 border-y border-black/5 bg-white/60 dark:border-white/5 dark:bg-white/[0.03]">
        <div class="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t.whyTitle }}</h2>
          <div class="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            <div v-for="item in t.why" :key="item.title" class="flex gap-4">
              <span
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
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
        </div>
      </section>

      <section class="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <div
          class="relative overflow-hidden rounded-3xl bg-[#141a24] px-8 py-14 text-center shadow-xl shadow-gray-900/20 sm:px-14 sm:py-16"
        >
          <div
            class="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_120%_at_50%_-10%,rgba(99,102,241,0.35),transparent_60%)]"
          ></div>
          <h2 class="relative text-balance text-2xl font-semibold tracking-tight text-white sm:text-3xl lg:text-4xl">
            {{ t.finalTitle }}
          </h2>
          <a
            :href="APP_URL"
            class="relative mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-gray-900 transition hover:bg-gray-100"
          >
            {{ t.finalCta }}
            <ArrowRight :size="16" />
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
