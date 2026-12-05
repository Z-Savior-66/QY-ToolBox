import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'icons/*.png'],
      manifest: {
        name: '清砚工具箱',
        short_name: '清砚',
        description: '纯前端、本地离线、隐私安全的图片、音频与视频处理工具箱',
        theme_color: '#1f2937',
        background_color: '#ffffff',
        display: 'standalone',
        lang: 'zh-CN',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm}'],
        // AVIF 编码 WASM 体积大（约 8MB），不进预缓存，首次使用时按需加载
        globIgnores: [
          '**/avif_*.wasm',
          '**/models/**',
          '**/ort/**',
          '**/rnnoise-*.js',
        ],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        runtimeCaching: [
          {
            // ONNX Runtime 的 JS/WASM 首次使用时缓存，之后可离线加载
            urlPattern: /\/ort\/.*\.(?:wasm|mjs)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'qingyan-ort-assets',
              expiration: { maxEntries: 8 },
            },
          },
          {
            // RNNoise 体积较大，不预缓存；首次使用后缓存以便离线
            urlPattern: /\/assets\/rnnoise-.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'qingyan-rnnoise',
              expiration: { maxEntries: 2 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: [
      '@jsquash/avif',
      '@jsquash/jpeg',
      '@jsquash/webp',
      '@jsquash/oxipng',
      '@shiguredo/rnnoise-wasm',
    ],
  },
  worker: {
    format: 'es',
  },
})
