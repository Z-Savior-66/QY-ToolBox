import { ref, onBeforeUnmount } from 'vue'

/**
 * 跟踪原生 <select> 的展开状态，用于旋转箭头图标。
 *
 * 浏览器没暴露原生 select 的 open/close 事件，只能用启发式：
 * - mousedown 切换（再次点击已展开的 select，浏览器会关闭下拉，状态也同步切换）
 * - change / blur / Esc 复位
 *
 * 用法：
 *   const { isOpen, handlers } = useSelectOpen()
 *   <select v-on="handlers">...</select>
 *   <ChevronDown :class="{ 'rotate-180': isOpen }" />
 *
 * 注意：v-on 对象语法的 key 必须是小写事件名（mousedown / change / blur / keydown），
 * 不能用 JSX 风格的 onMousedown。
 */
export function useSelectOpen() {
  const isOpen = ref(false)

  function toggle() {
    isOpen.value = !isOpen.value
  }
  function reset() {
    isOpen.value = false
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      isOpen.value = false
    } else if (e.key === 'Enter' || e.key === ' ') {
      isOpen.value = !isOpen.value
    }
  }

  // 兜底：点击 document 任何位置（捕获阶段）时，如果目标不在 select 内，复位箭头。
  // 这覆盖了"下拉已开、用户点击页面其他地方"但 select 焦点未移动的边缘场景。
  function onDocumentMousedown(e: MouseEvent) {
    if (!isOpen.value) return
    const target = e.target as HTMLElement | null
    if (target && !target.closest('select')) {
      isOpen.value = false
    }
  }
  document.addEventListener('mousedown', onDocumentMousedown, true)
  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDocumentMousedown, true)
  })

  return {
    isOpen,
    handlers: {
      mousedown: toggle,
      change: reset,
      blur: reset,
      keydown: onKeydown,
    },
  }
}
