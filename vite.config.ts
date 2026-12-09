import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

// GitHub Pages 项目站点位于 /<仓库名>/，构建时通过 PAGES_BASE 传入仓库名
const baseName = (process.env.PAGES_BASE || '').trim().replace(/^\/+|\/+$/g, '')
const base = baseName ? `/${baseName}/` : '/'
const qpdfNodeShim = fileURLToPath(new URL('./src/shims/qpdfNode.ts', import.meta.url))

export default defineConfig({
  base,
  plugins: [
    {
      // file-type 的流式读取仅用于 Node，浏览器构建中改为显式报错以移除 eval
      name: 'file-type-browser-stream',
      enforce: 'pre',
      transform(code, id) {
        if (!/node_modules[\\/]file-type[\\/]core\.js$/.test(id)) return null
        if (!code.includes("eval('require')")) return null
        return code.replace(
          "eval('require')",
          "(() => { throw new Error('浏览器不支持流式文件类型检测') })",
        )
      },
    },
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'icons/*.png'],
      manifest: {
        name: '清砚工具箱',
        short_name: '清砚',
        start_url: 'app/',
        description: '本地优先、隐私安全的图片、音视频与文档处理工具箱',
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
          '**/ort-image/**',
          '**/ort-transcribe/**',
          '**/ort-wasm-*.wasm',
          '**/tesseract/**',
          '**/rnnoise-*.js',
        ],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        runtimeCaching: [
          {
            // ONNX Runtime 的 JS/WASM 首次使用时缓存，之后可离线加载
            urlPattern: /\/(?:ort-image|ort-transcribe)\/.*\.(?:wasm|mjs)$/,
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
          {
            // Tesseract Worker 与 WASM 核心体积较大，首次 OCR 时缓存
            urlPattern: /\/tesseract\/.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'qingyan-tesseract',
              expiration: { maxEntries: 8 },
            },
          },
          {
            // 本地 OCR 语言包与桌面 AI 模型按需缓存
            urlPattern: /\/models\/.*\.(?:gz|onnx)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'qingyan-models',
              expiration: { maxEntries: 12 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    // qpdf-wasm 同时包含浏览器与 Node 分支，用占位模块替换 Node 内置模块以消除外部化警告
    alias: [
      { find: /^node:fs\/promises$/, replacement: qpdfNodeShim },
      { find: /^module$/, replacement: qpdfNodeShim },
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  server: {
    // 显式绑定 IPv4 回环：部分环境 localhost 解析到 ::1，但 IPv6 回环不可用时连接会被拒绝
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      // 大体积模型与 ORT 文件由脚本复制，无需参与 HMR 监听
      ignored: [
        '**/public/ort-image/**',
        '**/public/ort-transcribe/**',
        '**/public/models/**',
      ],
    },
  },
  optimizeDeps: {
    exclude: [
      '@jsquash/avif',
      '@jsquash/jpeg',
      '@jsquash/webp',
      '@jsquash/oxipng',
      '@shiguredo/rnnoise-wasm',
      '@silurus/ooxml',
    ],
  },
  worker: {
    format: 'es',
  },
  build: {
    // RNNoise 等大型引擎均为按需加载，单文件本身超过默认 500KB 阈值
    chunkSizeWarningLimit: 5120,
    rollupOptions: {
      input: {
        site: fileURLToPath(new URL('./index.html', import.meta.url)),
        app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
      },
    },
  },
})
