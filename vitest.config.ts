import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  resolve: {
    alias: [{ find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) }],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    // 不把测试结果缓存写进项目目录，缓存统一由外部环境管理
    cache: false,
  },
})
