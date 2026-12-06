#!/usr/bin/env node
/**
 * 开发服务器启动器
 *
 * 只启动 Vite；视频解析统一走线上 Worker，本机开发读取 .env.local 中的地址。
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')

function log(message) {
  process.stdout.write(`[开发] ${message}\n`)
}

function main() {
  let shuttingDown = false
  const vite = spawn(process.execPath, [VITE_BIN, ...process.argv.slice(2)], {
    cwd: ROOT,
    stdio: 'inherit',
  })

  function shutdown(code = 0) {
    if (shuttingDown) return
    shuttingDown = true
    if (vite.exitCode === null) vite.kill()
    process.exit(code)
  }

  vite.on('exit', (code, signal) => {
    if (shuttingDown) return
    if (signal) log(`Vite 已退出（${signal}）`)
    shutdown(code ?? 0)
  })
  vite.on('error', (error) => {
    process.stderr.write(`[开发] 启动失败：${error.message}\n`)
    shutdown(1)
  })

  process.on('SIGINT', () => shutdown(0))
  process.on('SIGTERM', () => shutdown(0))
}

try {
  main()
} catch (error) {
  process.stderr.write(`[开发] 启动失败：${error.message}\n`)
  process.exit(1)
}
