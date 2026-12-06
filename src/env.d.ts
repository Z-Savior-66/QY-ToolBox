/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** 线上视频解析 Worker 地址；未配置时线上版保持「敬请期待」 */
  readonly VITE_EXTRACT_SERVICE_URL?: string
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>
  export default component
}

declare module 'heic2any' {
  interface Heic2AnyOptions {
    blob: Blob
    toType?: 'image/jpeg' | 'image/png' | 'image/webp'
    quality?: number
    multiple?: boolean
  }
  function heic2any(options: Heic2AnyOptions): Promise<Blob | Blob[]>
  export default heic2any
}

declare module 'gifenc' {
  type RGBA = Uint8ClampedArray | Uint8Array
  export function quantize(
    rgba: RGBA,
    maxColors: number,
    options?: Record<string, unknown>,
  ): number[][]
  export function applyPalette(rgba: RGBA, palette: number[][], format?: string): Uint8Array
  export function GIFEncoder(options?: Record<string, unknown>): {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: Record<string, unknown>,
    ): void
    finish(): void
    bytes(): Uint8Array
  }
}

declare module 'utif' {
  interface UTIFStatic {
    encodeImage(
      rgba: Uint8Array | Uint8ClampedArray,
      w: number,
      h: number,
      metadata?: Record<string, unknown>,
    ): ArrayBuffer
  }
  const UTIF: UTIFStatic
  export default UTIF
}
