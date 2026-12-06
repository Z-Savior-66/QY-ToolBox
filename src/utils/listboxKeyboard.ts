/**
 * 列表键盘导航：上下方向键在 role="option" 之间移动焦点，Home/End 跳到首尾。
 * 作为 keydown 处理器挂在 role="listbox" 容器上，由选项按钮冒泡触发。
 */
export function moveListboxFocus(event: KeyboardEvent): void {
  const container = event.currentTarget as HTMLElement | null
  if (!container) return
  const options = Array.from(container.querySelectorAll<HTMLElement>('[role="option"]'))
  if (!options.length) return

  const current = options.indexOf(document.activeElement as HTMLElement)
  let next: number
  switch (event.key) {
    case 'ArrowDown':
      next = current < 0 ? 0 : (current + 1) % options.length
      break
    case 'ArrowUp':
      next = current <= 0 ? options.length - 1 : current - 1
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = options.length - 1
      break
    default:
      return
  }

  event.preventDefault()
  options[next]?.focus()
}
