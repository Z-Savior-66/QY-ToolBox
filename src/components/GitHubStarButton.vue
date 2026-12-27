<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Github } from 'lucide-vue-next'

defineProps<{
  /** 当前是否为深色模式（决定胶囊配色） */
  dark: boolean
  /** 悬停提示与无障碍名称 */
  label: string
}>()

const REPO_URL = 'https://github.com/Z-Savior-66/QY-ToolBox'
const CACHE_KEY = 'qingyan-toolbox:github-stars'
/** 星数缓存有效期；过期后先用旧值渲染，再在后台刷新 */
const CACHE_TTL = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT = 10_000

function toCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null
}

function parseGithubStars(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null
  return toCount((data as { stargazers_count?: unknown }).stargazers_count)
}

function parseUnghStars(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null
  const repo = (data as { repo?: unknown }).repo
  if (typeof repo !== 'object' || repo === null) return null
  return toCount((repo as { stars?: unknown }).stars)
}

/** 依次尝试的数据源：GitHub API 给精确值，ungh 代理在 API 限流时兜底 */
const STAR_SOURCES = [
  {
    url: 'https://api.github.com/repos/Z-Savior-66/QY-ToolBox',
    parse: parseGithubStars,
  },
  {
    url: 'https://ungh.cc/repos/Z-Savior-66/QY-ToolBox',
    parse: parseUnghStars,
  },
]

const stars = ref<number | null>(null)
/** 实际星数，按浏览器区域格式显示 */
const displayStars = computed(() => (stars.value === null ? null : stars.value.toLocaleString()))

function readCache(): { count: number; at: number } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as { count?: unknown; at?: unknown }
    if (typeof data.count !== 'number' || !Number.isFinite(data.count) || data.count < 0)
      return null
    if (typeof data.at !== 'number' || !Number.isFinite(data.at)) return null
    return { count: Math.floor(data.count), at: data.at }
  } catch {
    return null
  }
}

function writeCache(count: number) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ count, at: Date.now() }))
  } catch {
    // 存储不可用时只影响缓存，不影响本次展示
  }
}

let controllers: AbortController[] = []
let disposed = false

async function requestStars(url: string): Promise<unknown | null> {
  const controller = new AbortController()
  controllers.push(controller)
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return null
    return (await response.json()) as unknown
  } catch {
    // 离线、限流或请求被中止时继续尝试下一个来源
    return null
  } finally {
    clearTimeout(timer)
    controllers = controllers.filter((item) => item !== controller)
  }
}

async function loadStars() {
  for (const source of STAR_SOURCES) {
    if (disposed) return
    const data = await requestStars(source.url)
    if (data === null) continue
    const count = source.parse(data)
    if (count === null) continue
    stars.value = count
    writeCache(count)
    return
  }
}

onMounted(() => {
  const cache = readCache()
  if (cache) stars.value = cache.count
  if (!cache || Date.now() - cache.at > CACHE_TTL) void loadStars()
})

onBeforeUnmount(() => {
  disposed = true
  for (const controller of controllers) controller.abort()
  controllers = []
})
</script>

<template>
  <a
    :href="REPO_URL"
    target="_blank"
    rel="noopener noreferrer"
    class="gh-star tap-target relative"
    :title="label"
    :aria-label="label"
  >
    <span class="gs" :class="{ night: dark }">
      <Github :size="16" aria-hidden="true" />
      <span class="gs-label">Star</span>
      <span v-if="displayStars !== null" class="gs-count" aria-hidden="true">
        {{ displayStars }}
      </span>
    </span>
  </a>
</template>

<style scoped>
/* GitHub 星标徽章：与日夜/语言开关同款胶囊，宽度随星数自适应 */
.gh-star {
  font-size: 7px;
  line-height: 0;
  border-radius: 9999px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.gh-star:focus-visible {
  outline: 2px solid #111827;
  outline-offset: 2px;
}

.dark .gh-star:focus-visible {
  outline-color: #ffffff;
}

.gs {
  display: flex;
  align-items: center;
  gap: 0.9em;
  height: 4.6em;
  padding: 0 1.4em;
  border-radius: 2.3em;
  background: rgb(255 255 255 / 0.6);
  box-shadow:
    inset 0 0 0 0.1em rgb(15 23 42 / 0.08),
    inset 0 0.15em 0.35em rgb(15 23 42 / 0.06);
  color: #4b5563;
  transition:
    background-color 0.25s,
    color 0.5s;
}

.gh-star:hover .gs {
  background: rgb(255 255 255 / 0.85);
}

.gs.night {
  background: #1a1a1a;
  box-shadow: inset 0 0 0 0.1em #333;
  color: #f3f4f6;
}

.gh-star:hover .gs.night {
  background: #242424;
}

.gs-label {
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.gs-count {
  padding: 0.18em 0.5em;
  border-radius: 9999px;
  background: rgb(15 23 42 / 0.08);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
}

.gs.night .gs-count {
  background: rgb(255 255 255 / 0.14);
}
</style>
