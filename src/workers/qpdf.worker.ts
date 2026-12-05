/// <reference types="vite/client" />
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url'
import {
  configure,
  decrypt,
  encrypt,
  inspect,
  optimize,
  type EncryptOptions,
  type OptimizeOptions,
} from '@arshad-shah/qpdf-wasm'

configure({ wasmUrl })

type Operation = 'optimize' | 'encrypt' | 'decrypt' | 'inspect'

interface WorkerRequest {
  id: number
  op: Operation
  bytes: Uint8Array
  options?: unknown
  password?: string
}

interface WorkerResponse {
  id: number
  ok: boolean
  result?: unknown
  error?: { message: string; code?: string }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, op, bytes, options, password } = event.data
  try {
    let result: unknown
    if (op === 'optimize') {
      const output = await optimize(bytes, options as OptimizeOptions | undefined)
      result = { bytes: output.bytes, warnings: output.warnings }
    } else if (op === 'encrypt') {
      const output = await encrypt(bytes, options as EncryptOptions)
      result = { bytes: output.bytes, warnings: output.warnings }
    } else if (op === 'decrypt') {
      const output = await decrypt(bytes, password ?? '')
      result = { bytes: output.bytes, warnings: output.warnings }
    } else {
      result = await inspect(bytes, password)
    }
    const response: WorkerResponse = { id, ok: true, result }
    self.postMessage(response)
  } catch (error) {
    const response: WorkerResponse = {
      id,
      ok: false,
      error: {
        message: error instanceof Error ? error.message : String(error),
        code:
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code)
            : undefined,
      },
    }
    self.postMessage(response)
  }
}
