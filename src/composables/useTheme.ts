import { nextTick, ref, watch } from 'vue'

export type Theme = 'light' | 'dark'

export interface UseThemeOptions {
  /** 不同入口页（工具箱 / 官网）对应的浏览器地址栏 theme-color */
  themeColors?: { light: string; dark: string }
}

const STORAGE_KEY = 'qingyan-toolbox:theme'
const DEFAULT_THEME_COLORS = { light: '#ffffff', dark: '#111827' }

/** View Transitions API（部分浏览器尚未在类型库中声明） */
interface ViewTransitionLike {
  ready: Promise<void>
  finished?: Promise<void>
}
type StartViewTransition = (callback: () => void | Promise<void>) => ViewTransitionLike

/** 初始主题：优先用户上次选择，否则跟随系统 */
function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // 存储不可用时忽略
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

let transitionTimer: ReturnType<typeof setTimeout> | null = null
let switchSeq = 0

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 应用主题；animate 为 true 时启用降级的全局颜色过渡 */
function applyTheme(
  theme: Theme,
  animate = false,
  themeColors: { light: string; dark: string } = DEFAULT_THEME_COLORS,
) {
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    if (transitionTimer) clearTimeout(transitionTimer)
    transitionTimer = setTimeout(() => root.classList.remove('theme-transition'), 350)
  }
  root.classList.toggle('dark', theme === 'dark')
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? themeColors.dark : themeColors.light)
  }
}

export function useTheme(options?: UseThemeOptions) {
  const themeColors = options?.themeColors ?? DEFAULT_THEME_COLORS
  const theme = ref<Theme>(getInitialTheme())
  applyTheme(theme.value, false, themeColors)

  watch(theme, (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // 存储不可用时忽略
    }
  })

  /** 切换主题：支持时以点击位置为圆心做圆形扩散过渡 */
  function toggleTheme(event?: MouseEvent) {
    const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
    const root = document.documentElement
    const reduced = prefersReducedMotion()
    const startViewTransition = (
      document as Document & { startViewTransition?: StartViewTransition }
    ).startViewTransition?.bind(document)

    if (reduced || !event || !startViewTransition) {
      theme.value = next
      applyTheme(next, !reduced, themeColors)
      return
    }

    const seq = ++switchSeq
    const cleanup = () => {
      if (seq === switchSeq) root.classList.remove('theme-switching')
    }

    const x = event.clientX
    const y = event.clientY
    const transition = startViewTransition(async () => {
      // 暂停页面局部 CSS transition，避免组件颜色滞后于圆形扩散造成闪烁或色差
      root.classList.add('theme-switching')
      theme.value = next
      applyTheme(next, false, themeColors)
      // 等待 Vue 完成响应式 DOM 更新，确保新快照捕获到完整的目标主题画面
      await nextTick()
      // 强制结算样式，避免后续移除 theme-switching 时触发残余过渡
      void root.offsetHeight
    })

    transition.ready
      .then(() => {
        const radius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y),
        )
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
          },
          {
            duration: 450,
            easing: 'ease-in-out',
            fill: 'both',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {
        // 过渡被跳过时忽略
      })

    if (transition.finished) {
      transition.finished.finally(cleanup)
    } else {
      window.setTimeout(cleanup, 500)
    }
  }

  return { theme, toggleTheme }
}
