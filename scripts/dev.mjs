#!/usr/bin/env node
/**
 * 开发服务器启动器
 *
 * 只启动 Vite；视频解析统一走线上 Worker，本机开发读取 .env.local 中的地址。
 */
import { spawn, execFileSync } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const PORT = Number(readArg('--port') ?? 5173)
const HOST = '127.0.0.1'

function log(message) {
  process.stdout.write(`[开发] ${message}\n`)
}

function readArg(name) {
  const index = process.argv.indexOf(name)
  return index > -1 ? process.argv[index + 1] : undefined
}

function canListen() {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', (error) => resolve(error.code !== 'EADDRINUSE'))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(PORT, HOST)
  })
}

function listeningPids() {
  try {
    const output = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' })
    const pids = output
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/))
      .filter((cols) => cols.length >= 5 && cols[3] === 'LISTENING' && cols[1].endsWith(`:${PORT}`))
      .map((cols) => cols[4])
    return [...new Set(pids)]
  } catch {
    return []
  }
}

function commandLineOf(pid) {
  try {
    const output = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
      ],
      { encoding: 'utf8' },
    )
    return output.replace(/\//g, '\\').toLowerCase()
  } catch {
    return ''
  }
}

// 只认 Vite 启动脚本：项目路径可能含中文且 CIM 读取存在编码差异，匹配 ASCII 路径段
const VITE_SCRIPT = /node_modules\\vite\\bin\\vite\.js/

/**
 * VS Code 结束调试时只终止外层 shell，Vite 子进程会残留并占住端口，
 * 导致下一次启动直接失败。启动前识别并结束本项目遗留的 Vite 进程。
 */
async function releasePort() {
  if (await canListen()) return
  const pids = listeningPids()
  if (process.platform === 'win32') {
    const stale = pids.filter((pid) => VITE_SCRIPT.test(commandLineOf(pid)))
    if (stale.length) {
      for (const pid of stale) {
        execFileSync('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' })
      }
      for (let i = 0; i < 50 && !(await canListen()); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      log(`已结束上次未退出的开发服务器（PID ${stale.join('、')}）`)
      return
    }
  }
  process.stderr.write(
    `[开发] 端口 ${PORT} 已被其他程序占用${pids.length ? `（PID ${pids.join('、')}）` : ''}，请先关闭该程序\n`,
  )
  process.exit(1)
}

async function main() {
  await releasePort()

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
  process.on('SIGHUP', () => shutdown(0))
}

main().catch((error) => {
  process.stderr.write(`[开发] 启动失败：${error.message}\n`)
  process.exit(1)
})
