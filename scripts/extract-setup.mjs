#!/usr/bin/env node
/**
 * 视频提取解析引擎安装脚本
 *
 * 从上游固定提交下载源码，应用本项目的兼容补丁，并用本机 Go 工具链
 * 构建单文件解析器。工具与构建缓存放在 D:\KFGJ（Windows）。
 */
import { spawnSync } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { get as httpsGet } from 'node:https'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_COMMIT = '00e8e118c7c52e287b6b06858639ee86aab0579c'
const SOURCE_ZIP = `https://github.com/wujunwei928/parse-video/archive/${SOURCE_COMMIT}.zip`
const SOURCE_FOLDER = `parse-video-${SOURCE_COMMIT}`
const PATCH_DIR = path.join(PROJECT_ROOT, 'scripts', 'extract', 'patches')
const BIN_NAME = process.platform === 'win32' ? 'parse-video.exe' : 'parse-video'
const force = process.argv.includes('--force')

function sharedRoot() {
  if (process.env.QINGYAN_SHARED_ROOT) return process.env.QINGYAN_SHARED_ROOT
  if (process.platform === 'win32' && existsSync('D:\\KFGJ')) return 'D:\\KFGJ'
  return path.join(homedir(), '.qingyan-toolbox')
}

const SHARED = sharedRoot()
const CACHE = path.join(SHARED, 'cache', 'parse-video-go')
const SRC_ROOT = path.join(CACHE, 'src')
const BIN_DIR = path.join(SHARED, 'parse-video')
const BIN = path.join(BIN_DIR, BIN_NAME)
const DOWNLOADS = path.join(SHARED, 'downloads')

function log(message) {
  process.stdout.write(`[安装] ${message}\n`)
}

function fail(message) {
  process.stderr.write(`[安装] ${message}\n`)
  process.exit(1)
}

function fileExists(file) {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

function download(url, destination, redirects = 5) {
  return new Promise((resolve, reject) => {
    const request = httpsGet(url, (res) => {
      if (
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location &&
        redirects > 0
      ) {
        res.resume()
        download(new URL(res.headers.location, url).toString(), destination, redirects - 1)
          .then(resolve)
          .catch(reject)
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`下载失败（HTTP ${res.statusCode}）：${url}`))
        return
      }
      const total = Number(res.headers['content-length'] || 0)
      let received = 0
      let lastTick = 0
      mkdirSync(path.dirname(destination), { recursive: true })
      const file = createWriteStream(destination)
      res.on('data', (chunk) => {
        received += chunk.length
        const now = Date.now()
        if (total && now - lastTick > 500) {
          lastTick = now
          process.stdout.write(`\r[安装] 下载 ${Math.round((received / total) * 100)}%`)
        }
      })
      res.pipe(file)
      file.on('finish', () => {
        file.close()
        if (total) process.stdout.write('\r[安装] 下载 100%\n')
        resolve()
      })
      file.on('error', reject)
      res.on('error', reject)
    })
    request.on('error', reject)
    request.setTimeout(120000, () => request.destroy(new Error('下载超时')))
  })
}

function extractZip(archive, destination) {
  mkdirSync(destination, { recursive: true })
  const attempts =
    process.platform === 'win32'
      ? [
          ['tar', ['-xf', archive, '-C', destination]],
          [
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              `Expand-Archive -LiteralPath '${archive.replace(/'/g, "''")}' -DestinationPath '${destination.replace(/'/g, "''")}' -Force`,
            ],
          ],
        ]
      : [
          ['unzip', ['-q', archive, '-d', destination]],
          ['tar', ['-xf', archive, '-C', destination]],
        ]
  for (const [command, args] of attempts) {
    const result = spawnSync(command, args, { stdio: 'ignore' })
    if (result.status === 0) return
  }
  fail('解压源码失败，请确认系统自带 tar 或 unzip 命令')
}

function findGo() {
  const candidates = [
    process.env.QINGYAN_GO_BIN,
    process.platform === 'win32' ? 'D:\\KFGJ\\Go\\go\\bin\\go.exe' : null,
    'go',
  ].filter(Boolean)
  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['version'], { stdio: 'pipe', windowsHide: true })
    if (result.status === 0) return candidate
  }
  return null
}

async function latestGoZip() {
  const goos = process.platform === 'win32' ? 'windows' : process.platform
  const goarch = process.arch === 'arm64' ? 'arm64' : 'amd64'
  try {
    const response = await fetch('https://go.dev/dl/?mode=json', {
      signal: AbortSignal.timeout(15000),
    })
    const releases = await response.json()
    for (const release of releases) {
      if (!release.stable) continue
      const file = release.files?.find(
        (item) =>
          item.os === goos &&
          item.arch === goarch &&
          (goos === 'windows' ? item.filename.endsWith('.zip') : item.filename.endsWith('.tar.gz')),
      )
      if (file) return { url: `https://go.dev/dl/${file.filename}`, name: file.filename }
    }
  } catch {
    // 网络不可用时使用固定版本
  }
  if (process.platform === 'win32') {
    return { url: 'https://go.dev/dl/go1.27.4.windows-amd64.zip', name: 'go1.27.4.windows-amd64.zip' }
  }
  return {
    url: `https://go.dev/dl/go1.27.4.${goos}-${goarch}.tar.gz`,
    name: `go1.27.4.${goos}-${goarch}.tar.gz`,
  }
}

async function ensureGo() {
  const existing = findGo()
  if (existing) return existing
  log('未找到 Go 工具链，准备下载到共享工具目录…')
  const { url, name } = await latestGoZip()
  const archive = path.join(DOWNLOADS, name)
  if (!fileExists(archive)) await download(url, archive)
  const goRoot = path.join(SHARED, 'Go')
  if (name.endsWith('.zip')) {
    extractZip(archive, goRoot)
  } else {
    mkdirSync(goRoot, { recursive: true })
    const result = spawnSync('tar', ['-xzf', archive, '-C', goRoot], { stdio: 'inherit' })
    if (result.status !== 0) fail('解压 Go 工具链失败')
  }
  const go = process.platform === 'win32' ? path.join(goRoot, 'go', 'bin', 'go.exe') : path.join(goRoot, 'go', 'bin', 'go')
  if (!fileExists(go)) fail(`Go 工具链安装后未找到可执行文件：${go}`)
  log(`Go 工具链已安装：${go}`)
  return go
}

function locateSource() {
  if (process.env.QINGYAN_EXTRACT_SRC && fileExists(path.join(process.env.QINGYAN_EXTRACT_SRC, 'go.mod'))) {
    return process.env.QINGYAN_EXTRACT_SRC
  }
  return path.join(SRC_ROOT, SOURCE_FOLDER)
}

function applyPatches(sourceDir) {
  const parserDir = path.join(sourceDir, 'parser')
  const marker = path.join(sourceDir, '.qingyan-patched')
  // 每次都覆盖补丁文件，避免源码缓存残留旧补丁
  for (const file of ['outbound.go', 'vars.go', 'redbook.go', 'weibo.go']) {
    const patch = path.join(PATCH_DIR, file)
    if (!fileExists(patch)) fail(`缺少补丁文件：${patch}`)
    writeFileSync(path.join(parserDir, file), readFileSync(patch))
  }
  writeFileSync(
    marker,
    `${JSON.stringify({ commit: SOURCE_COMMIT, patchedAt: new Date().toISOString() }, null, 2)}\n`,
  )
  log('已应用本机代理与 Cookie 兼容补丁')
}

async function ensureSource() {
  const configured = locateSource()
  if (fileExists(path.join(configured, 'go.mod'))) {
    applyPatches(configured)
    return configured
  }
  mkdirSync(SRC_ROOT, { recursive: true })
  const archive = path.join(DOWNLOADS, `parse-video-${SOURCE_COMMIT}.zip`)
  if (!fileExists(archive)) {
    log('正在下载解析引擎源码…')
    await download(SOURCE_ZIP, archive)
  }
  log('正在解压源码…')
  const temp = path.join(SRC_ROOT, '.extract-tmp')
  rmSync(temp, { recursive: true, force: true })
  extractZip(archive, temp)
  const extracted = path.join(temp, SOURCE_FOLDER)
  if (!fileExists(path.join(extracted, 'go.mod'))) {
    fail('源码压缩包结构异常，未找到 go.mod')
  }
  rmSync(configured, { recursive: true, force: true })
  renameSync(extracted, configured)
  rmSync(temp, { recursive: true, force: true })
  applyPatches(configured)
  return configured
}

async function main() {
  log(`共享工具目录：${SHARED}`)
  if (fileExists(BIN) && !force) {
    log(`解析引擎已存在：${BIN}`)
    log('如需重新构建，请运行 npm run extract:setup -- --force')
    return
  }
  if (!fileExists(path.join(PATCH_DIR, 'outbound.go'))) {
    fail(`缺少补丁目录：${PATCH_DIR}`)
  }
  const go = await ensureGo()
  const sourceDir = await ensureSource()
  mkdirSync(BIN_DIR, { recursive: true })
  const cacheRoot = path.join(SHARED, 'cache')
  const env = {
    ...process.env,
    CGO_ENABLED: '0',
    GOPATH: path.join(cacheRoot, 'go-path'),
    GOMODCACHE: path.join(cacheRoot, 'go-mod'),
    GOCACHE: path.join(cacheRoot, 'go-build'),
    GOTMPDIR: path.join(cacheRoot, 'go-tmp'),
    GOFLAGS: '-mod=mod',
  }
  for (const key of ['GOPATH', 'GOMODCACHE', 'GOCACHE', 'GOTMPDIR']) {
    mkdirSync(env[key], { recursive: true })
  }
  log('正在构建解析引擎…')
  const result = spawnSync(
    go,
    ['build', '-trimpath', '-ldflags', '-s -w', '-o', BIN, '.'],
    { cwd: sourceDir, env, stdio: 'inherit', windowsHide: true },
  )
  if (result.status !== 0 || !fileExists(BIN)) {
    fail('构建失败，请检查上方 Go 输出')
  }
  log(`安装完成：${BIN}`)
  log('下一步运行：npm run extract')
}

main().catch((error) => fail(error.message))
