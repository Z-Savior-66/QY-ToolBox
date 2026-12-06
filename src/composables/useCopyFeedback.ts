import { onBeforeUnmount, ref } from 'vue'
import { copyText } from '@/utils/office/common'

/** 复制到剪贴板并给出短暂反馈：记录最近复制的键，2 秒后复位 */
export function useCopyFeedback(duration = 2000) {
  const copiedKey = ref('')
  let timer: ReturnType<typeof setTimeout> | null = null

  async function copy(key: string, value: string): Promise<boolean> {
    if (!value) return false
    try {
      await copyText(value)
      copiedKey.value = key
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        copiedKey.value = ''
      }, duration)
      return true
    } catch {
      return false
    }
  }

  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer)
  })

  return { copiedKey, copy }
}
