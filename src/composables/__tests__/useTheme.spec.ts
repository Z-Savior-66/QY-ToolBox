import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, watch, type EffectScope } from 'vue'
import { useTheme } from '../useTheme'

const scopes: EffectScope[] = []

function createScope() {
  const scope = effectScope()
  scopes.push(scope)
  return scope
}

interface Deferred<T = void> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

interface FakeDomOptions {
  savedTheme?: string | null
  prefersDark?: boolean
  reducedMotion?: boolean
  supportViewTransition?: boolean
}

function setupFakeDom(options: FakeDomOptions = {}) {
  const classes = new Set<string>()
  const storage = new Map<string, string>()
  if (options.savedTheme) storage.set('qingyan-toolbox:theme', options.savedTheme)

  let themeColor = '#ffffff'
  const metaEl = {
    setAttribute: vi.fn((name: string, value: string) => {
      if (name === 'content') themeColor = value
    }),
    get content() {
      return themeColor
    },
  }

  const animateCalls: Array<{ keyframes: unknown; options: unknown }> = []
  let reflowCount = 0

  const root = {
    classList: {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
      contains: (name: string) => classes.has(name),
      toggle: (name: string, force?: boolean) => {
        const next = force ?? !classes.has(name)
        if (next) classes.add(name)
        else classes.delete(name)
        return next
      },
    },
    get offsetHeight() {
      reflowCount += 1
      return 800
    },
    animate: vi.fn((keyframes: unknown, opts: unknown) => {
      animateCalls.push({ keyframes, options: opts })
      return {}
    }),
  }

  const transitions: Array<{
    callbackDone: Promise<void>
    ready: Deferred<void>
    finished: Deferred<void>
  }> = []

  const doc: Record<string, unknown> = {
    documentElement: root,
    querySelector: vi.fn((selector: string) =>
      selector === 'meta[name="theme-color"]' ? metaEl : null,
    ),
  }

  if (options.supportViewTransition !== false) {
    doc.startViewTransition = vi.fn((callback: () => void | Promise<void>) => {
      const ready = createDeferred<void>()
      const finished = createDeferred<void>()
      const callbackDone = Promise.resolve(callback())
      transitions.push({ callbackDone, ready, finished })
      return { ready: ready.promise, finished: finished.promise }
    })
  }

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    matchMedia: vi.fn((query: string) => ({
      matches:
        query === '(prefers-color-scheme: dark)'
          ? Boolean(options.prefersDark)
          : query === '(prefers-reduced-motion: reduce)'
            ? Boolean(options.reducedMotion)
            : false,
    })),
  }

  const localStorageMock = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value)
    },
  }

  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  vi.stubGlobal('localStorage', localStorageMock)

  return {
    classes,
    storage,
    metaEl,
    animateCalls,
    transitions,
    getReflowCount: () => reflowCount,
    doc,
  }
}

afterEach(() => {
  while (scopes.length) scopes.pop()?.stop()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('useTheme', () => {
  it('View Transition 回调会等待 Vue 更新完成并锁定过渡期间样式，结束后清理', async () => {
    const dom = setupFakeDom({ savedTheme: 'light' })
    let postWatchRan = false

    const result = createScope().run(() => {
      const api = useTheme()
      watch(
        api.theme,
        () => {
          postWatchRan = true
        },
        { flush: 'post' },
      )
      return api
    })!

    expect(result.theme.value).toBe('light')
    expect(dom.classes.has('dark')).toBe(false)

    result.toggleTheme({ clientX: 900, clientY: 32 } as MouseEvent)
    expect(dom.transitions).toHaveLength(1)

    // 回调尚未 settle 时已添加 theme-switching 与 dark，但尚未完成 post flush
    expect(dom.classes.has('theme-switching')).toBe(true)
    expect(dom.classes.has('dark')).toBe(true)

    await dom.transitions[0].callbackDone
    // 回调完成时 Vue 的 post watch 已经执行且强制刷新了样式
    expect(postWatchRan).toBe(true)
    expect(dom.getReflowCount()).toBeGreaterThan(0)
    expect(dom.classes.has('theme-switching')).toBe(true)

    dom.transitions[0].ready.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(dom.animateCalls).toHaveLength(1)
    expect(dom.animateCalls[0].options).toMatchObject({
      duration: 450,
      easing: 'ease-in-out',
      fill: 'both',
      pseudoElement: '::view-transition-new(root)',
    })

    dom.transitions[0].finished.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(dom.classes.has('theme-switching')).toBe(false)
  })

  it('连续快速切换时旧过渡结束不会提前移除新过渡的 theme-switching', async () => {
    const dom = setupFakeDom({ savedTheme: 'light' })
    const { toggleTheme } = createScope().run(() => useTheme())!

    toggleTheme({ clientX: 100, clientY: 20 } as MouseEvent)
    toggleTheme({ clientX: 100, clientY: 20 } as MouseEvent)
    expect(dom.transitions).toHaveLength(2)
    expect(dom.classes.has('theme-switching')).toBe(true)

    dom.transitions[0].finished.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(dom.classes.has('theme-switching')).toBe(true)

    dom.transitions[1].finished.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(dom.classes.has('theme-switching')).toBe(false)
  })

  it('减弱动效模式下跳过 View Transition 与全局过渡动画', () => {
    const dom = setupFakeDom({ savedTheme: 'light', reducedMotion: true })
    const { theme, toggleTheme } = createScope().run(() => useTheme())!

    toggleTheme({ clientX: 100, clientY: 20 } as MouseEvent)
    expect(theme.value).toBe('dark')
    expect(dom.classes.has('dark')).toBe(true)
    expect(dom.classes.has('theme-transition')).toBe(false)
    expect(dom.classes.has('theme-switching')).toBe(false)
    expect(dom.transitions).toHaveLength(0)
  })

  it('不支持 View Transitions 时降级为 theme-transition 过渡并支持自定义 themeColors', () => {
    vi.useFakeTimers()
    const dom = setupFakeDom({ savedTheme: 'light', supportViewTransition: false })
    const { theme, toggleTheme } = createScope().run(() =>
      useTheme({ themeColors: { light: '#f7f6f2', dark: '#0d1014' } }),
    )!

    expect(dom.metaEl.content).toBe('#f7f6f2')
    toggleTheme({ clientX: 100, clientY: 20 } as MouseEvent)
    expect(theme.value).toBe('dark')
    expect(dom.classes.has('theme-transition')).toBe(true)
    expect(dom.metaEl.content).toBe('#0d1014')

    vi.advanceTimersByTime(350)
    expect(dom.classes.has('theme-transition')).toBe(false)
  })
})
