import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const base = 'https://huggingface.co/cgb/photo-restore-onnx/resolve/main'
const tessdata = 'https://tessdata.projectnaptha.com/4.0.0'
const models = [
  { dir: 'public/models', name: 'yunet_2023mar.onnx', url: `${base}/yunet_2023mar.onnx?download=true` },
  {
    dir: 'public/models',
    name: 'gfpgan_v1.4_fp16.onnx',
    url: `${base}/gfpgan_v1.4_fp16.onnx?download=true`,
  },
  {
    dir: 'public/models/tesseract',
    name: 'eng.traineddata.gz',
    url: `${tessdata}/eng.traineddata.gz`,
  },
  {
    dir: 'public/models/tesseract',
    name: 'chi_sim.traineddata.gz',
    url: `${tessdata}/chi_sim.traineddata.gz`,
  },
]

// CI 只需要 OCR 语言包，避免把体积较大的 AI 模型一并部署到静态站点
const ocrOnly = process.argv.includes('--ocr-only')
const selected = ocrOnly
  ? models.filter((model) => model.dir === 'public/models/tesseract')
  : models

for (const model of selected) {
  fs.mkdirSync(model.dir, { recursive: true })
  const dest = path.join(model.dir, model.name)
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`已存在 ${model.name}`)
    continue
  }
  console.log(`下载 ${model.name} ...`)
  const response = await fetch(model.url, {
    headers: { 'User-Agent': 'qingyan-toolbox' },
    redirect: 'follow',
  })
  if (!response.ok || !response.body) {
    throw new Error(`下载失败：${response.status} ${response.statusText}`)
  }
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(dest))
  console.log(`完成 ${model.name}`)
}
