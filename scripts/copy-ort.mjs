import fs from 'node:fs'
import path from 'node:path'

const from = 'node_modules/onnxruntime-web/dist'
const to = 'public/ort'
const files = [
  'ort.webgpu.min.mjs',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]

fs.mkdirSync(to, { recursive: true })
for (const file of files) {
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
