import { teleaInpaint } from '@/utils/inpaint'
import type { InpaintWorkerRequest, InpaintWorkerResponse } from '@/types/inpaint'

const scope = self as unknown as {
  postMessage: (message: InpaintWorkerResponse, transfer?: Transferable[]) => void
  onmessage: ((event: MessageEvent<InpaintWorkerRequest>) => void) | null
}

scope.onmessage = (event) => {
  const message = event.data
  if (message.type !== 'run') return
  const { id, width, height, radius } = message
  try {
    const pixels = message.pixels
    const mask = message.mask
    let lastProgress = -1
    const result = teleaInpaint(pixels, width, height, mask, {
      radius,
      onProgress: (progress) => {
        if (progress < 1 && progress - lastProgress < 0.01) return
        lastProgress = progress
        scope.postMessage({ type: 'progress', id, progress })
      },
    })
    const buffer = result.buffer as ArrayBuffer
    scope.postMessage({ type: 'done', id, width, height, pixels: result }, [buffer])
  } catch (error) {
    scope.postMessage({
      type: 'error',
      id,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
