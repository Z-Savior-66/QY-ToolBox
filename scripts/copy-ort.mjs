import fs from 'node:fs'
import path from 'node:path'

const copies = [
  {
    from: 'node_modules/onnxruntime-web/dist',
    to: 'public/ort-image',
    files: [
      'ort.webgpu.min.mjs',
      'ort-wasm-simd-threaded.jsep.mjs',
      'ort-wasm-simd-threaded.jsep.wasm',
    ],
  },
  {
    // transformers.js 内置的 onnxruntime-web 版本与本项目不同，需单独复制
    from: 'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist',
    to: 'public/ort-transcribe',
    files: ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'],
  },
]

for (const copy of copies) {
  if (!fs.existsSync(copy.from)) continue
  fs.mkdirSync(copy.to, { recursive: true })
  for (const file of copy.files) {
    const src = path.join(copy.from, file)
    const dest = path.join(copy.to, file)
    if (!fs.existsSync(src)) {
      throw new Error(`缺少 ${src}，请先安装依赖`)
    }
    if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) {
      continue
    }
    fs.copyFileSync(src, dest)
    console.log(`复制 ${file}`)
  }
}
