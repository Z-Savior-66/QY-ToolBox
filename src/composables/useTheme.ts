import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'qingyan-toolbox:theme'

/** View Transitions API（部分浏览器尚未在类型库中声明） */
interface ViewTransitionLike {
  ready: Promise<void>
}
type StartViewTransition = (callback: () => void) => ViewTransitionLike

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

/** 应用主题；animate 为 true 时启用降级的全局颜色过渡 */
function applyTheme(theme: Theme, animate = false) {
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    if (transitionTimer) clearTimeout(transitionTimer)
    transitionTimer = setTimeout(() => root.classList.remove('theme-transition'), 350)
  }
  root.classList.toggle('dark', theme === 'dark')
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#111827' : '#ffffff')
  }
}

export function useTheme() {
  const theme = ref<Theme>(getInitialTheme())
  applyTheme(theme.value)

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
    const startViewTransition = (
      document as Document & { startViewTransition?: StartViewTransition }
    ).startViewTransition?.bind(document)

    if (!event || !startViewTransition) {
      theme.value = next
      applyTheme(next, true)
      return
    }

    const x = event.clientX
    const y = event.clientY
    const transition = startViewTransition(() => {
      theme.value = next
      // 同步应用主题，确保过渡捕获到切换后的画面
      applyTheme(next)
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
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {
        // 过渡被跳过时忽略
      })
  }

  return { theme, toggleTheme }
}
