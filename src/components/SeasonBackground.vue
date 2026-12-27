<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Container, ISourceOptions } from '@tsparticles/engine'
import type { Theme } from '@/composables/useTheme'
import {
  buildSeasonScene,
  getSeasonFromMonth,
  type SceneLayout,
  type Season,
} from '@/utils/seasonScene'

const props = defineProps<{
  theme: Theme
}>()

interface ImageEntry {
  name: string
  src: string
  width: number
  height: number
  replaceColor: boolean
}

type SeasonOptions = ISourceOptions & { preload: ImageEntry[] }

interface SeasonStyle {
  colors: { light: string[]; dark: string[] }
  shape: (color: string) => string
  count: number
  size: [number, number]
  opacity: { light: [number, number]; dark: [number, number] }
  speed: [number, number]
  angle: number
  drift: [number, number]
  rotateSpeed: [number, number]
}

const CONTAINER_ID = 'qingyan-season-background'
const SVG_SIZE = 100

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** 五瓣樱花 */
function blossomSvg(color: string): string {
  const petals = [0, 72, 144, 216, 288]
    .map(
      (angle) =>
        `<ellipse cx="50" cy="26" rx="13" ry="19" fill="${color}" transform="rotate(${angle} 50 50)"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_SIZE} ${SVG_SIZE}">${petals}<circle cx="50" cy="50" r="6.5" fill="#fde68a"/></svg>`
}

/** 带叶脉的叶片 */
function leafSvg(color: string): string {
  const veins = [
    'M50 34L36 24',
    'M50 50L33 40',
    'M50 64L36 56',
    'M50 34L64 24',
    'M50 50L67 40',
    'M50 64L64 56',
  ]
    .map(
      (d) =>
        `<path d="${d}" stroke="rgba(255,255,255,0.38)" stroke-width="2.4" stroke-linecap="round"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_SIZE} ${SVG_SIZE}"><path d="M50 6C70 16 84 38 82 60 80 80 66 92 50 96 34 92 20 80 18 60 16 38 30 16 50 6Z" fill="${color}"/><path d="M50 14L50 88" stroke="rgba(255,255,255,0.5)" stroke-width="3" stroke-linecap="round"/>${veins}</svg>`
}

/** 银杏叶 */
function ginkgoSvg(color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_SIZE} ${SVG_SIZE}"><path d="M50 72C37 62 18 56 15 36 13 21 27 10 39 18 46 23 49 32 50 39 51 32 54 23 61 18 73 10 87 21 85 36 82 56 63 62 50 72Z" fill="${color}"/><path d="M50 72L50 92" stroke="${color}" stroke-width="5" stroke-linecap="round"/></svg>`
}

/** 六角雪花 */
function snowflakeSvg(color: string): string {
  const arm = `<path d="M50 6V94"/><path d="M50 24L41 16M50 24L59 16M50 37L43 30M50 37L57 30"/><path d="M50 76L41 84M50 76L59 84M50 63L43 70M50 63L57 70"/>`
  const arms = [0, 60, 120]
    .map((angle) => `<g transform="rotate(${angle} 50 50)">${arm}</g>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_SIZE} ${SVG_SIZE}"><g fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round">${arms}</g><circle cx="50" cy="50" r="5" fill="${color}"/></svg>`
}

const SEASON_STYLES: Record<Season, SeasonStyle> = {
  spring: {
    colors: {
      light: ['#ec4899', '#f472b6', '#fb7185'],
      dark: ['#f9a8d4', '#fbcfe8', '#fda4af'],
    },
    shape: blossomSvg,
    count: 26,
    size: [10, 22],
    opacity: { light: [0.42, 0.68], dark: [0.25, 0.5] },
    speed: [0.4, 0.9],
    angle: 45,
    drift: [-0.012, 0.012],
    rotateSpeed: [0.5, 2],
  },
  summer: {
    colors: {
      light: ['#16a34a', '#22c55e', '#15803d'],
      dark: ['#4ade80', '#86efac', '#22c55e'],
    },
    shape: leafSvg,
    count: 20,
    size: [12, 24],
    opacity: { light: [0.4, 0.62], dark: [0.22, 0.42] },
    speed: [0.25, 0.6],
    angle: 55,
    drift: [-0.01, 0.01],
    rotateSpeed: [0.3, 1.2],
  },
  autumn: {
    colors: {
      light: ['#d97706', '#ea580c', '#b45309'],
      dark: ['#fbbf24', '#fb923c', '#f59e0b'],
    },
    shape: ginkgoSvg,
    count: 28,
    size: [12, 24],
    opacity: { light: [0.46, 0.74], dark: [0.3, 0.55] },
    speed: [0.5, 1.1],
    angle: 45,
    drift: [-0.016, 0.016],
    rotateSpeed: [0.8, 2.6],
  },
  winter: {
    colors: {
      light: ['#3b82f6', '#60a5fa', '#93c5fd'],
      dark: ['#bae6fd', '#e0f2fe', '#ffffff'],
    },
    shape: snowflakeSvg,
    count: 34,
    size: [6, 16],
    opacity: { light: [0.48, 0.78], dark: [0.3, 0.6] },
    speed: [0.3, 0.7],
    angle: 25,
    drift: [-0.004, 0.004],
    rotateSpeed: [0.3, 1],
  },
}

/** 按季节与明暗模式生成粒子配置 */
function buildOptions(season: Season, theme: Theme, fpsLimit: number): SeasonOptions {
  const style = SEASON_STYLES[season]
  const tone = theme === 'dark' ? 'dark' : 'light'
  const colors = style.colors[tone]
  const images: ImageEntry[] = colors.map((color, index) => ({
    name: `${season}-${index}`,
    src: toDataUri(style.shape(color)),
    width: SVG_SIZE,
    height: SVG_SIZE,
    replaceColor: false,
  }))
  const [sizeMin, sizeMax] = style.size
  const [speedMin, speedMax] = style.speed
  const [driftMin, driftMax] = style.drift
  const [rotateMin, rotateMax] = style.rotateSpeed
  const [opacityMin, opacityMax] = style.opacity[tone]
  const count = window.innerWidth < 640 ? Math.round(style.count * 0.6) : style.count

  return {
    fullScreen: { enable: false },
    fpsLimit,
    detectRetina: true,
    particles: {
      number: { value: count },
      // 图片形状本身不着色，但渲染器要求粒子带填充色才会绘制
      paint: {
        fill: { enable: true, color: { value: colors[0] } },
      },
      shape: {
        type: 'images',
        options: { images: images.map((image) => ({ ...image })) },
      },
      opacity: { value: { min: opacityMin, max: opacityMax } },
      size: { value: { min: sizeMin, max: sizeMax } },
      move: {
        enable: true,
        direction: 'bottom',
        speed: { min: speedMin, max: speedMax },
        angle: { value: style.angle, offset: 0 },
        straight: false,
        drift: { min: driftMin, max: driftMax },
        warp: true,
        outModes: { default: 'out' },
      },
      rotate: {
        value: { min: 0, max: 360 },
        direction: 'random',
        animation: { enable: true, speed: { min: rotateMin, max: rotateMax }, sync: true },
      },
    } as ISourceOptions['particles'],
    preload: images,
  }
}

let refreshRatePromise: Promise<number> | null = null

function getRefreshRate(): Promise<number> {
  refreshRatePromise ??= new Promise<number>((resolve) => {
    let first = 0
    let last = 0
    let frames = 0
    const tick = (now: number) => {
      if (!first) {
        first = now
      } else {
        last = now
        frames++
      }
      if (now - first >= 320) {
        const rate = frames > 0 ? (frames * 1000) / (last - first) : 60
        resolve(Math.min(320, Math.max(60, Math.ceil(rate) + 1)))
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  return refreshRatePromise
}

let enginePromise: Promise<typeof import('@tsparticles/engine')> | null = null

/** 按需加载引擎与所需插件，避免拖慢首屏 */
function getEngine(): Promise<typeof import('@tsparticles/engine')> {
  enginePromise ??= (async () => {
    const [engine, move, opacity, size, rotate, paint, outModes, hexColor, image] =
      await Promise.all([
        import('@tsparticles/engine'),
        import('@tsparticles/plugin-move'),
        import('@tsparticles/updater-opacity'),
        import('@tsparticles/updater-size'),
        import('@tsparticles/updater-rotate'),
        import('@tsparticles/updater-paint'),
        import('@tsparticles/updater-out-modes'),
        import('@tsparticles/plugin-hex-color'),
        import('@tsparticles/shape-image'),
      ])
    const { tsParticles } = engine
    await Promise.all([
      move.loadMovePlugin(tsParticles),
      opacity.loadOpacityUpdater(tsParticles),
      size.loadSizeUpdater(tsParticles),
      rotate.loadRotateUpdater(tsParticles),
      paint.loadPaintUpdater(tsParticles),
      outModes.loadOutModesUpdater(tsParticles),
      hexColor.loadHexColorPlugin(tsParticles),
      image.loadImageShape(tsParticles),
    ])
    return engine
  })()
  return enginePromise
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
const lightSceneRef = ref<HTMLImageElement | null>(null)
const darkSceneRef = ref<HTMLImageElement | null>(null)
const reduceMotionQuery =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
const reducedMotion = ref(reduceMotionQuery?.matches ?? false)

/** 竖屏使用竖版构图，横屏（含手机横屏）使用横版构图 */
const portraitQuery =
  typeof window !== 'undefined' ? window.matchMedia('(orientation: portrait)') : null
const sceneLayout = ref<SceneLayout>(portraitQuery?.matches ? 'mobile' : 'desktop')

/** 背景季节随月份自动切换 */
const season = ref<Season>(getSeasonFromMonth(new Date().getMonth() + 1))

let container: Container | null = null
let loadedEngine: typeof import('@tsparticles/engine') | null = null
let loadToken = 0
let recolorToken = 0
let seasonTimer: number | null = null

/** 浅/深双层场景图常驻，切换主题仅改 opacity，避免更换 SVG data URI 时异步解码产生空帧闪烁 */
const lightSceneUrl = computed(() => buildSeasonScene(season.value, 'light', sceneLayout.value))
const darkSceneUrl = computed(() => buildSeasonScene(season.value, 'dark', sceneLayout.value))

function predecodeSceneImages() {
  void lightSceneRef.value?.decode().catch(() => {})
  void darkSceneRef.value?.decode().catch(() => {})
}

/** 已预解码的粒子贴图缓存（键为 `${season}:${tone}:${index}`） */
const spriteCache = new Map<string, HTMLImageElement>()
const spritePromises = new Map<string, Promise<HTMLImageElement | null>>()

function loadDecodedSprite(key: string, src: string): Promise<HTMLImageElement | null> {
  const cached = spriteCache.get(key)
  if (cached) return Promise.resolve(cached)
  let pending = spritePromises.get(key)
  if (!pending) {
    pending = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image()
      img.width = SVG_SIZE
      img.height = SVG_SIZE
      const done = () => {
        spriteCache.set(key, img)
        resolve(img)
      }
      const fail = () => resolve(null)
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(done, done)
        } else {
          done()
        }
      }
      img.onerror = fail
      img.src = src
    }).finally(() => {
      spritePromises.delete(key)
    })
    spritePromises.set(key, pending)
  }
  return pending
}

function getCachedSprites(targetSeason: Season, targetTheme: Theme): HTMLImageElement[] | null {
  const style = SEASON_STYLES[targetSeason]
  const tone = targetTheme === 'dark' ? 'dark' : 'light'
  const colors = style.colors[tone]
  const list: HTMLImageElement[] = []
  for (let index = 0; index < colors.length; index++) {
    const cached = spriteCache.get(`${targetSeason}:${tone}:${index}`)
    if (!cached) return null
    list.push(cached)
  }
  return list
}

function ensureSprites(targetSeason: Season, targetTheme: Theme): Promise<HTMLImageElement[] | null> {
  const style = SEASON_STYLES[targetSeason]
  const tone = targetTheme === 'dark' ? 'dark' : 'light'
  const colors = style.colors[tone]
  return Promise.all(
    colors.map((color, index) =>
      loadDecodedSprite(`${targetSeason}:${tone}:${index}`, toDataUri(style.shape(color))),
    ),
  ).then((list) => (list.every((item): item is HTMLImageElement => item !== null) ? list : null))
}

function preloadSeasonSprites(targetSeason: Season) {
  void ensureSprites(targetSeason, 'light')
  void ensureSprites(targetSeason, 'dark')
}

async function rebuild() {
  const token = ++loadToken
  container?.destroy(true)
  container = null
  if (reducedMotion.value) return

  await nextTick()
  const canvas = canvasRef.value
  if (!canvas || token !== loadToken) return

  try {
    const [engine, fpsLimit] = await Promise.all([getEngine(), getRefreshRate()])
    if (token !== loadToken) return
    loadedEngine = engine
    const instance = await engine.tsParticles.load({
      id: CONTAINER_ID,
      element: canvas,
      options: buildOptions(season.value, props.theme, fpsLimit),
    })
    if (token !== loadToken) {
      instance?.destroy(true)
      return
    }
    container = instance ?? null
    preloadSeasonSprites(season.value)
  } catch (error) {
    console.warn('季节背景初始化失败', error)
  }
}

interface CachedParticleImage {
  name?: string
  element?: HTMLImageElement
}

interface ParticleWithImage {
  image?: {
    data?: CachedParticleImage
    element?: HTMLImageElement
  }
  shapeData?: {
    name?: string
  }
}

/** 原子替换引擎缓存与各粒子的贴图引用，避免直接修改绘制中元素的 src 导致闪灭 */
function applySpritesToContainer(
  engine: typeof import('@tsparticles/engine'),
  target: Container,
  targetSeason: Season,
  sprites: HTMLImageElement[],
): boolean {
  const getImages = (
    engine.tsParticles as unknown as {
      getImages?: (c: Container) => CachedParticleImage[]
    }
  ).getImages
  const images = getImages?.(target)
  if (!images) return false

  const byName = new Map<string, HTMLImageElement>()
  let updated = 0
  sprites.forEach((sprite, index) => {
    const name = `${targetSeason}-${index}`
    byName.set(name, sprite)
    const image = images.find((entry) => entry.name === name)
    if (image) {
      image.element = sprite
      updated++
    }
  })
  if (updated !== sprites.length) return false

  const total = target.particles.count
  for (let i = 0; i < total; i++) {
    const particle = target.particles.get(i) as unknown as ParticleWithImage | undefined
    const name = particle?.image?.data?.name ?? particle?.shapeData?.name
    if (!name || !particle?.image) continue
    const nextSprite = byName.get(name)
    if (nextSprite) particle.image.element = nextSprite
  }
  return true
}

/** 主题切换时原地替换粒子贴图，保留粒子当前位置，避免整层重新随机分布或闪灭 */
function recolorParticles() {
  if (!container || reducedMotion.value) return
  const current = container
  const targetSeason = season.value
  const targetTheme = props.theme
  const token = ++recolorToken

  const cached = getCachedSprites(targetSeason, targetTheme)
  if (cached && loadedEngine) {
    if (!applySpritesToContainer(loadedEngine, current, targetSeason, cached)) {
      void rebuild()
    }
    return
  }

  void Promise.all([getEngine(), ensureSprites(targetSeason, targetTheme)]).then(
    ([engine, sprites]) => {
      if (token !== recolorToken || container !== current || reducedMotion.value) return
      loadedEngine = engine
      if (!sprites || !applySpritesToContainer(engine, current, targetSeason, sprites)) {
        void rebuild()
      }
    },
  )
}

function syncSeason() {
  const next = getSeasonFromMonth(new Date().getMonth() + 1)
  if (next !== season.value) season.value = next
}

function onReduceMotionChange() {
  reducedMotion.value = reduceMotionQuery?.matches ?? false
  void rebuild()
}

function syncSceneLayout() {
  sceneLayout.value = portraitQuery?.matches ? 'mobile' : 'desktop'
}

watch(season, rebuild, { flush: 'post' })
watch([lightSceneUrl, darkSceneUrl], predecodeSceneImages, { flush: 'post' })
watch(() => props.theme, recolorParticles, { flush: 'sync' })

onMounted(() => {
  reduceMotionQuery?.addEventListener('change', onReduceMotionChange)
  portraitQuery?.addEventListener('change', syncSceneLayout)
  document.addEventListener('visibilitychange', syncSeason)
  seasonTimer = window.setInterval(syncSeason, 30 * 60 * 1000)
  predecodeSceneImages()
  void rebuild()
})

onBeforeUnmount(() => {
  loadToken++
  recolorToken++
  reduceMotionQuery?.removeEventListener('change', onReduceMotionChange)
  portraitQuery?.removeEventListener('change', syncSceneLayout)
  document.removeEventListener('visibilitychange', syncSeason)
  if (seasonTimer !== null) window.clearInterval(seasonTimer)
  container?.destroy(true)
  container = null
})
</script>

<template>
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[100lvh] transform-gpu overflow-hidden"
  >
    <img
      ref="lightSceneRef"
      :src="lightSceneUrl"
      alt=""
      decoding="sync"
      draggable="false"
      class="h-full w-full select-none object-cover"
    />
    <img
      ref="darkSceneRef"
      :src="darkSceneUrl"
      alt=""
      decoding="sync"
      draggable="false"
      class="season-dark-layer absolute inset-0 h-full w-full select-none object-cover opacity-0 dark:opacity-100"
    />
  </div>
  <!-- 粒子层置于内容与侧边栏之上，让雪花等飘过整个界面；仍低于弹窗、提示层 -->
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-x-0 top-0 z-[45] h-[100lvh] transform-gpu overflow-hidden"
  >
    <canvas ref="canvasRef" class="pointer-events-none absolute inset-0 h-full w-full"></canvas>
  </div>
</template>
