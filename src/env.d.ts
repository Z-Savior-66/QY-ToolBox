/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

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
