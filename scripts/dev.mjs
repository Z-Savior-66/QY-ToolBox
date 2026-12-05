#!/usr/bin/env node
/**
 * 开发服务器启动器
 *
 * Vite 与视频提取本地服务一起启动；解析服务已运行或未安装时不会阻塞开发。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const EXTRACT_SCRIPT = path.join(ROOT, 'scripts', 'extract-service.mjs')
const BIN_NAME = process.platform === 'win32' ? 'parse-video.exe' : 'parse-video'
const isWindows = process.platform === 'win32'

function serviceUrl() {
  const host = process.env.QINGYAN_EXTRACT_HOST || '127.0.0.1'
  const port = process.env.QINGYAN_EXTRACT_PORT || '3219'
  const checkHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host
  return `http://${checkHost}:${port}`
}

const SERVICE_URL = serviceUrl()

function findEngine() {
  const candidates = [process.env.QINGYAN_EXTRACT_BIN]
  if (process.env.QINGYAN_SHARED_ROOT) {
    candidates.push(path.join(process.env.QINGYAN_SHARED_ROOT, 'parse-video', BIN_NAME))
  } else if (isWindows && existsSync('D:\\KFGJ')) {
    candidates.push(path.join('D:\\KFGJ', 'parse-video', BIN_NAME))
  }
  candidates.push(path.join(ROOT, 'tools', 'parse-video', BIN_NAME))
  return candidates.filter(Boolean).find((candidate) => {
    try {
      return statSync(candidate).isFile()
    } catch {
      return false
    }
  })
}

async function serviceRunning() {
  try {
    const response = await fetch(`${SERVICE_URL}/health`, { signal: AbortSignal.timeout(800) })
    if (!response.ok) return false
    const data = await response.json()
    return data.service === 'qingyan-video-extract'
  } catch {
    return false
  }
}

function log(message) {
  process.stdout.write(`[开发] ${message}\n`)
}

function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (isWindows) {
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      // 进程已退出
    }
    return
  }
  try {
    child.kill('SIGTERM')
  } catch {
    // 进程已退出
  }
}

async function main() {
  let shuttingDown = false
  let serviceStarted = false
  let vite = null
  let service = null

  function shutdown(code = 0) {
    if (shuttingDown) return
    shuttingDown = true
    if (serviceStarted) killTree(service)
    if (vite && vite.exitCode === null) vite.kill()
    process.exit(code)
  }

  vite = spawn(process.execPath, [VITE_BIN, ...process.argv.slice(2)], {
    cwd: ROOT,
    stdio: 'inherit',
  })
  vite.on('exit', (code, signal) => {
    if (shuttingDown) return
    if (signal) log(`Vite 已退出（${signal}）`)
    shutdown(code ?? 0)
  })

  if (await serviceRunning()) {
    log(`视频提取服务已在运行：${SERVICE_URL}`)
  } else if (!findEngine()) {
    log('未找到视频提取解析引擎，已跳过启动；需要时运行 npm run extract:setup')
  } else {
    service = spawn(process.execPath, [EXTRACT_SCRIPT], { cwd: ROOT, stdio: 'inherit' })
    serviceStarted = true
    service.on('exit', (code, signal) => {
      if (!shuttingDown) {
        log(`视频提取服务已退出（code=${code ?? 'null'}, signal=${signal ?? 'null'}）`)
      }
    })
  }

  process.on('SIGINT', () => shutdown(0))
  process.on('SIGTERM', () => shutdown(0))
}

main().catch((error) => {
  process.stderr.write(`[开发] 启动失败：${error.message}\n`)
  process.exit(1)
})
