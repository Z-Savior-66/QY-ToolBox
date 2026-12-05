import fs from 'node:fs'
import path from 'node:path'

const coreDir = 'node_modules/tesseract.js-core'
const coreFiles = fs
  .readdirSync(coreDir)
  .filter((file) => /^tesseract-core.*\.wasm\.js$/.test(file))
const sources = [
  ...coreFiles.map((file) => ({ from: coreDir, file })),
  { from: 'node_modules/tesseract.js/dist', file: 'worker.min.js' },
]
const to = 'public/tesseract'

fs.mkdirSync(to, { recursive: true })
for (const { from, file } of sources) {
  const src = path.join(from, file)
  const dest = path.join(to, file)
  if (!fs.existsSync(src)) {
    throw new Error(`缺少 ${src}，请先安装依赖`)
  }
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) {
    continue
  }
  fs.copyFileSync(src, dest)
  console.log(`复制 ${file}`)
}
