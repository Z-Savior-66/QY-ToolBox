import Pica from 'pica'
import type {
  ColorAdjustments,
  ConcreteFormat,
  CutoutSettings,
  GifSettings,
  GridSlice,
  PresetFrame,
  ProcessSettings,
  RestoreSettings,
  StitchSettings,
  WatermarkPosition,
} from '@/types'

/** 已解析具体输出格式的处理参数（original 已在入队处理时解析） */
type ResolvedSettings = Omit<ProcessSettings, 'format'> & { format: ConcreteFormat }

/** 画布尺寸上限：超出后自动等比缩小，避免超大图导致内存溢出或 Canvas 尺寸超限 */
const MAX_SIDE = 12000
const MAX_AREA = 50_000_000 // 5000 万像素

/** 处理被用户取消 */
export class ProcessCancelledError extends Error {
  constructor() {
    super('已取消')
    this.name = 'ProcessCancelledError'
  }
}

export interface ProcessOptions {
  /** 进度回调：百分比 0-100 与当前阶段 */
  onProgress?: (percent: number, stage: string) => void
  /** 返回 true 时中止处理（在阶段边界检查） */
  shouldCancel?: () => boolean
  /** 水印渲染选项（为空不添加水印） */
  watermark?: WatermarkRenderOptions | null
  /** 调色参数（为空不调色） */
  color?: ColorAdjustments | null
  /** 常用尺寸画框（为空按普通缩放处理） */
  frame?: PresetFrame | null
  /** 九宫格切片（为空不切图） */
  grid?: GridSlice | null
  /** 本地抠图参数（为空不抠图） */
  cutout?: CutoutSettings | null
  /** 老照片修复参数（为空不修复） */
  restore?: RestoreSettings | null
  /** AI 人脸修复（为空跳过） */
  aiFaceRestore?: (
    canvas: HTMLCanvasElement,
    onProgress: (fraction: number) => void,
    shouldCancel: () => boolean,
  ) => Promise<HTMLCanvasElement>
}

/** 老照片修复默认值（保持原样） */
export const DEFAULT_RESTORE_SETTINGS: RestoreSettings = {
  denoise: 0,
  sharpen: 0,
  whiteBalance: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  ai: false,
}

/** 是否与原图一致（无需修复） */
export function isRestoreIdentity(restore: RestoreSettings): boolean {
  return (
    restore.denoise === 0 &&
    restore.sharpen === 0 &&
    restore.whiteBalance === 0 &&
    restore.brightness === 100 &&
    restore.contrast === 100 &&
    restore.saturation === 100
  )
}

/**
 * 分析图片并生成自适应修复参数：
 * - 白平衡按低饱和像素的色偏、亮度按平均亮度、对比度按亮度标准差
 * - 饱和度按平均饱和度、锐化按边缘强度、降噪按高频残差中位数
 */
export async function analyzeRestoreSettings(imageUrl: string): Promise<Partial<RestoreSettings>> {
  const img = await decodeImage(imageUrl)
  const MAX_SIDE = 320
  const scale = Math.min(MAX_SIDE / img.naturalWidth, MAX_SIDE / img.naturalHeight, 1)
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return {}
  ctx.drawImage(img, 0, 0, width, height)
  const data = ctx.getImageData(0, 0, width, height).data

  let sumLum = 0
  let sumLum2 = 0
  let sumSat = 0
  let neutralR = 0
  let neutralG = 0
  let neutralB = 0
  let neutralCount = 0
  let count = 0

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const sat = max === 0 ? 0 : (max - min) / max
    sumSat += sat
    // 仅低饱和像素参与色偏估计，避免把本身色彩丰富的画面误判为偏色
    if (max > 0 && sat < 0.25) {
      neutralR += r
      neutralG += g
      neutralB += b
      neutralCount++
    }
    sumLum += lum
    sumLum2 += lum * lum
    count++
  }

  const meanLum = sumLum / count
  const stdLum = Math.sqrt(Math.max(0, sumLum2 / count - meanLum * meanLum))
  const meanSat = sumSat / count

  // 缩略图会把噪点抹平，噪声与锐度必须在原始分辨率上估计
  const cropSize = Math.min(512, img.naturalWidth, img.naturalHeight)
  const cropCanvas = document.createElement('canvas')
  cropCanvas.width = cropSize
  cropCanvas.height = cropSize
  const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true })
  let edge = 0
  let noise = 0
  if (cropCtx) {
    const cropX = Math.floor((img.naturalWidth - cropSize) / 2)
    const cropY = Math.floor((img.naturalHeight - cropSize) / 2)
    cropCtx.drawImage(img, cropX, cropY, cropSize, cropSize, 0, 0, cropSize, cropSize)
    const cropData = cropCtx.getImageData(0, 0, cropSize, cropSize).data
    const cropLuma = new Float32Array(cropSize * cropSize)
    for (let p = 0; p < cropLuma.length; p++) {
      cropLuma[p] = getLuma(cropData, p * 4)
    }

    // 先做 3×3 平滑再统计梯度，避免把噪点误判成细节
    const smoothLuma = new Float32Array(cropSize * cropSize)
    for (let y = 0; y < cropSize; y++) {
      const y0 = Math.max(0, y - 1)
      const y1 = Math.min(cropSize - 1, y + 1)
      for (let x = 0; x < cropSize; x++) {
        const x0 = Math.max(0, x - 1)
        const x1 = Math.min(cropSize - 1, x + 1)
        let sum = 0
        for (let sy = y0; sy <= y1; sy++) {
          const row = sy * cropSize
          for (let sx = x0; sx <= x1; sx++) sum += cropLuma[row + sx]
        }
        smoothLuma[y * cropSize + x] = sum / ((y1 - y0 + 1) * (x1 - x0 + 1))
      }
    }

    let edgeSum = 0
    let edgeCount = 0
    for (let y = 0; y < cropSize - 1; y++) {
      for (let x = 0; x < cropSize - 1; x++) {
        const p = y * cropSize + x
        edgeSum +=
          Math.abs(smoothLuma[p] - smoothLuma[p + 1]) +
          Math.abs(smoothLuma[p] - smoothLuma[p + cropSize])
        edgeCount++
      }
    }
    edge = edgeCount > 0 ? edgeSum / edgeCount : 0

    const residuals: number[] = []
    for (let y = 1; y < cropSize - 1; y += 2) {
      for (let x = 1; x < cropSize - 1; x += 2) {
        let sum = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += cropLuma[(y + dy) * cropSize + (x + dx)]
          }
        }
        residuals.push(Math.abs(cropLuma[y * cropSize + x] - sum / 9))
      }
    }
    residuals.sort((a, b) => a - b)
    noise = residuals.length > 0 ? residuals[Math.floor(residuals.length / 2)] : 0
  }

  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value))
  // 低饱和像素过少时不足以判断色偏，只保留轻微校正
  const hasNeutral = neutralCount >= Math.max(16, count * 0.01)
  const neutralMeanR = neutralCount > 0 ? neutralR / neutralCount : 0
  const neutralMeanG = neutralCount > 0 ? neutralG / neutralCount : 0
  const neutralMeanB = neutralCount > 0 ? neutralB / neutralCount : 0
  const cast = hasNeutral
    ? (Math.max(neutralMeanR, neutralMeanG, neutralMeanB) -
        Math.min(neutralMeanR, neutralMeanG, neutralMeanB)) /
      255
    : 0

  // 绝大多数像素接近中性灰时，视为黑白/泛黄老照片，不做饱和度增强
  const isMonochrome = neutralCount / count > 0.6 && meanSat < 0.2

  return {
    denoise: clamp(Math.round(noise * 8), 10, 70),
    sharpen: clamp(Math.round(60 - edge * 3 - noise * 0.5), 20, 60),
    whiteBalance: clamp(Math.round(cast * (isMonochrome ? 600 : 400)), 20, 80),
    brightness: clamp(Math.round(100 + (150 - meanLum) * 0.5), 85, 135),
    contrast: clamp(Math.round(100 + (55 - stdLum) * 2), 100, 180),
    saturation:
      isMonochrome || meanSat < 0.08
        ? 100
        : clamp(Math.round(100 + (0.35 - meanSat) * 120), 100, 130),
  }
}

/** 单像素亮度 */
function getLuma(data: Uint8ClampedArray, i: number): number {
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
}

/** 可分离滑动窗口盒式滤波，边界按最近像素延伸 */
function boxFilterStrip(
  src: Float32Array,
  dst: Float32Array,
  temp: Float32Array,
  width: number,
  height: number,
  radius: number,
): void {
  const window = radius * 2 + 1
  const inv = 1 / window

  for (let y = 0; y < height; y++) {
    const row = y * width
    let sum = 0
    for (let x = -radius; x <= radius; x++) {
      sum += src[row + Math.min(width - 1, Math.max(0, x))]
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum * inv
      const add = Math.min(width - 1, x + radius + 1)
      const sub = Math.max(0, x - radius)
      sum += src[row + add] - src[row + sub]
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0
    for (let y = -radius; y <= radius; y++) {
      sum += temp[Math.min(height - 1, Math.max(0, y)) * width + x]
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * inv
      const add = Math.min(height - 1, y + radius + 1)
      const sub = Math.max(0, y - radius)
      sum += temp[add * width + x] - temp[sub * width + x]
    }
  }
}

/**
 * 导向滤波降噪（He et al. self-guided filter）：
 * 用局部均值与方差判断平坦/边缘区域，平坦处强力平滑、边缘处保持原值。
 * 按水平条带处理，避免整图多份浮点缓冲造成内存峰值。
 */
function guidedFilterLuma(
  luma: Float32Array,
  width: number,
  height: number,
  radius: number,
  eps: number,
  blend: number,
): Float32Array {
  const out = new Float32Array(width * height)
  const stripH = 256
  const maxSubH = stripH + radius * 2
  const size = width * maxSubH
  const input = new Float32Array(size)
  const meanI = new Float32Array(size)
  const meanII = new Float32Array(size)
  const a = new Float32Array(size)
  const b = new Float32Array(size)
  const temp = new Float32Array(size)

  for (let y0 = 0; y0 < height; y0 += stripH) {
    const y1 = Math.min(height, y0 + stripH)
    const top = Math.max(0, y0 - radius)
    const bottom = Math.min(height, y1 + radius)
    const subH = bottom - top
    const count = width * subH
    input.set(luma.subarray(top * width, bottom * width), 0)

    boxFilterStrip(input, meanI, temp, width, subH, radius)
    for (let i = 0; i < count; i++) {
      meanII[i] = input[i] * input[i]
    }
    boxFilterStrip(meanII, a, temp, width, subH, radius)
    for (let i = 0; i < count; i++) {
      const variance = Math.max(0, a[i] - meanI[i] * meanI[i])
      const ai = variance / (variance + eps)
      meanII[i] = ai
      b[i] = meanI[i] * (1 - ai)
    }
    boxFilterStrip(meanII, a, temp, width, subH, radius)
    boxFilterStrip(b, meanII, temp, width, subH, radius)

    for (let y = y0; y < y1; y++) {
      const localRow = (y - top) * width
      const globalRow = y * width
      for (let x = 0; x < width; x++) {
        const i = localRow + x
        const filtered = a[i] * input[i] + meanII[i]
        const original = luma[globalRow + x]
        out[globalRow + x] = original + (filtered - original) * blend
      }
    }
  }
  return out
}

/**
 * 边缘保留降噪：对亮度做导向滤波，再把明暗变化叠加回 RGB，
 * 黑白老照片能有效去颗粒，彩色照片不会出现通道错位。
 */
function denoiseRestore(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number,
): void {
  const s = Math.min(1, strength / 100)
  // 滤波半径随分辨率变化，让预览图与最终输出的观感接近
  const radius = Math.max(2, Math.min(6, Math.round(Math.min(width, height) / 500) + 1))
  const eps = (6 + s * 40) ** 2
  const blend = 0.6 + s * 0.4
  const luma = new Float32Array(width * height)
  for (let p = 0; p < luma.length; p++) {
    luma[p] = getLuma(data, p * 4)
  }
  const filtered = guidedFilterLuma(luma, width, height, radius, eps, blend)

  for (let p = 0; p < luma.length; p++) {
    const delta = filtered[p] - luma[p]
    if (delta === 0) continue
    const i = p * 4
    data[i] += delta
    data[i + 1] += delta
    data[i + 2] += delta
  }
}

/** 灰度世界白平衡，按强度在原始通道与均衡结果之间过渡 */
function applyRestoreWhiteBalance(data: Uint8ClampedArray, strength: number): void {
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    sumR += data[i]
    sumG += data[i + 1]
    sumB += data[i + 2]
    count++
  }
  if (count === 0) return
  const meanR = sumR / count
  const meanG = sumG / count
  const meanB = sumB / count
  const avg = (meanR + meanG + meanB) / 3
  const s = strength / 100
  const scale = (mean: number) => (mean > 0 ? 1 + (avg / mean - 1) * s : 1)
  const sr = scale(meanR)
  const sg = scale(meanG)
  const sb = scale(meanB)
  for (let i = 0; i < data.length; i += 4) {
    data[i] *= sr
    data[i + 1] *= sg
    data[i + 2] *= sb
  }
}

/**
 * CLAHE（限制对比度的自适应直方图均衡，OpenCV 同类实现）：
 * 分块统计直方图并裁剪峰值，再对相邻分块做双线性插值，
 * 提升旧照片局部层次，同时避免整图均衡造成的噪点放大。
 */
function applyClahe(
  luma: Float32Array,
  width: number,
  height: number,
  clipFactor: number,
): Float32Array {
  const tilesX = 8
  const tilesY = 8
  const tileW = width / tilesX
  const tileH = height / tilesY
  const luts = new Uint8ClampedArray(tilesX * tilesY * 256)
  const bins = new Uint32Array(256)

  for (let ty = 0; ty < tilesY; ty++) {
    const y0 = Math.floor(ty * tileH)
    const y1 = ty === tilesY - 1 ? height : Math.floor((ty + 1) * tileH)
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = Math.floor(tx * tileW)
      const x1 = tx === tilesX - 1 ? width : Math.floor((tx + 1) * tileW)
      bins.fill(0)
      let total = 0
      for (let y = y0; y < y1; y++) {
        const row = y * width
        for (let x = x0; x < x1; x++) {
          const v = Math.max(0, Math.min(255, Math.round(luma[row + x])))
          bins[v]++
          total++
        }
      }

      const base = (ty * tilesX + tx) * 256
      if (total === 0) {
        for (let v = 0; v < 256; v++) luts[base + v] = v
        continue
      }

      const clipLimit = Math.max(1, Math.round((total / 256) * clipFactor))
      let excess = 0
      for (let v = 0; v < 256; v++) {
        if (bins[v] > clipLimit) {
          excess += bins[v] - clipLimit
          bins[v] = clipLimit
        }
      }
      const perBin = excess / 256
      let acc = 0
      for (let v = 0; v < 256; v++) {
        acc += bins[v] + perBin
        luts[base + v] = Math.round((acc / total) * 255)
      }
    }
  }

  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const gy = Math.max(0, Math.min(tilesY - 1, y / tileH - 0.5))
    const ty0 = Math.floor(gy)
    const ty1 = Math.min(tilesY - 1, ty0 + 1)
    const wy = gy - ty0
    const row = y * width
    for (let x = 0; x < width; x++) {
      const gx = Math.max(0, Math.min(tilesX - 1, x / tileW - 0.5))
      const tx0 = Math.floor(gx)
      const tx1 = Math.min(tilesX - 1, tx0 + 1)
      const wx = gx - tx0
      const v = Math.max(0, Math.min(255, Math.round(luma[row + x])))
      const top =
        luts[(ty0 * tilesX + tx0) * 256 + v] * (1 - wx) +
        luts[(ty0 * tilesX + tx1) * 256 + v] * wx
      const bottom =
        luts[(ty1 * tilesX + tx0) * 256 + v] * (1 - wx) +
        luts[(ty1 * tilesX + tx1) * 256 + v] * wx
      out[row + x] = top * (1 - wy) + bottom * wy
    }
  }
  return out
}

/** 估计亮度图的残余噪声（3×3 邻域残差中位数） */
function estimateLumaNoise(luma: Float32Array, width: number, height: number): number {
  const step = width * height > 2_000_000 ? 4 : 2
  const residuals: number[] = []
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      let sum = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += luma[(y + dy) * width + (x + dx)]
        }
      }
      residuals.push(Math.abs(luma[y * width + x] - sum / 9))
    }
  }
  residuals.sort((a, b) => a - b)
  return residuals.length > 0 ? residuals[Math.floor(residuals.length / 2)] : 0
}

/** 估计 RGBA 数据中的亮度噪声 */
function estimateRgbaNoise(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  const step = width * height > 2_000_000 ? 4 : 2
  const residuals: number[] = []
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const center = getLuma(data, (y * width + x) * 4)
      let sum = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += getLuma(data, ((y + dy) * width + (x + dx)) * 4)
        }
      }
      residuals.push(Math.abs(center - sum / 9))
    }
  }
  residuals.sort((a, b) => a - b)
  return residuals.length > 0 ? residuals[Math.floor(residuals.length / 2)] : 0
}

/**
 * 色调处理：
 * - 对比度 > 100 时，用 CLAHE 增强局部层次（残留噪声越大，增强越克制）
 * - 对比度 < 100 时，向中灰压缩
 * - 亮度用 gamma 曲线，保留高光而非直接乘法
 * - 饱和度最后处理，黑白图不会受影响
 */
function applyRestoreTone(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  settings: RestoreSettings,
): void {
  const { brightness, contrast, saturation } = settings
  const count = width * height
  const luma = new Float32Array(count)
  for (let p = 0; p < count; p++) {
    luma[p] = getLuma(data, p * 4)
  }

  // 平坦区域的残留噪声会被 CLAHE 放大，按噪声水平衰减局部对比度
  const noiseGuard = Math.max(0.35, Math.min(1, 1 - estimateLumaNoise(luma, width, height) / 18))
  const contrastStrength = Math.max(0, Math.min(1, (contrast - 100) / 50)) * noiseGuard
  const clahe =
    contrastStrength > 0 ? applyClahe(luma, width, height, 1 + contrastStrength * 2.5) : null
  const flatten = contrast < 100 ? contrast / 100 : 1
  const gammaExponent = brightness > 0 ? 100 / brightness : 100
  const satFactor = saturation / 100

  for (let p = 0; p < count; p++) {
    const i = p * 4
    const oldLuma = luma[p]
    let target = oldLuma
    if (clahe) {
      target = oldLuma + (clahe[p] - oldLuma) * contrastStrength
    } else if (contrast < 100) {
      target = 128 + (oldLuma - 128) * flatten
    }

    if (brightness <= 0) {
      target = 0
    } else if (brightness !== 100) {
      target = 255 * Math.pow(Math.max(0, target) / 255, gammaExponent)
    }

    // 用亮度增益而非加法，彩色照片的色相和饱和度不会被冲淡
    const gain = oldLuma > 1 ? Math.max(0, Math.min(3.5, target / oldLuma)) : 1
    let r = data[i] * gain
    let g = data[i + 1] * gain
    let b = data[i + 2] * gain

    if (saturation !== 100) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      r = lum + (r - lum) * satFactor
      g = lum + (g - lum) * satFactor
      b = lum + (b - lum) * satFactor
    }

    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }
}

/** 阈值化 USM 锐化（同 OpenCV/Photoshop 反锐化掩模）：半径随图片尺寸增大，只增强有效边缘 */
function applyRestoreSharpen(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  strength: number,
): void {
  const width = canvas.width
  const height = canvas.height
  const radius = Math.max(1, Math.min(3, Math.round(Math.min(width, height) / 1500) + 1))
  const temp = document.createElement('canvas')
  temp.width = width
  temp.height = height
  const tctx = temp.getContext('2d', { willReadFrequently: true })
  if (!tctx) return
  tctx.filter = `blur(${radius}px)`
  tctx.drawImage(canvas, 0, 0)

  const original = ctx.getImageData(0, 0, width, height)
  const blurred = tctx.getImageData(0, 0, width, height)
  const data = original.data
  const blurData = blurred.data
  // 阈值随噪声提高，避免把颗粒也当成细节锐化
  const noise = estimateRgbaNoise(data, width, height)
  const amount = (strength / 100) * 1.8 * Math.max(0.45, Math.min(1, 1 - noise / 24))
  const threshold = Math.max(2.5, noise * 1.3)

  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = data[i + c] - blurData[i + c]
      if (Math.abs(diff) > threshold) {
        data[i + c] = data[i + c] + diff * amount
      }
    }
  }
  ctx.putImageData(original, 0, 0)
}

/** 分析图片并生成基础调色参数（亮度/对比度/饱和度/鲜艳度） */
export async function analyzeColorSettings(
  imageUrl: string,
): Promise<Partial<ColorAdjustments>> {
  const img = await decodeImage(imageUrl)
  const MAX_SIDE = 320
  const scale = Math.min(MAX_SIDE / img.naturalWidth, MAX_SIDE / img.naturalHeight, 1)
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return {}
  ctx.drawImage(img, 0, 0, width, height)
  const data = ctx.getImageData(0, 0, width, height).data

  let sumLum = 0
  let sumLum2 = 0
  let sumSat = 0
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    sumSat += max === 0 ? 0 : (max - min) / max
    sumLum += lum
    sumLum2 += lum * lum
    count++
  }
  if (count === 0) return {}

  const meanLum = sumLum / count
  const stdLum = Math.sqrt(Math.max(0, sumLum2 / count - meanLum * meanLum))
  const meanSat = sumSat / count
  const isColor = meanSat >= 0.08
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value))

  return {
    brightness: clamp(Math.round(100 + (135 - meanLum) * 0.35), 90, 115),
    contrast: clamp(Math.round(100 + (50 - stdLum) * 0.7), 100, 125),
    saturation: isColor ? clamp(Math.round(100 + (0.3 - meanSat) * 80), 100, 115) : 100,
    vibrance: isColor ? clamp(Math.round((0.22 - meanSat) * 80), 0, 25) : 0,
  }
}

/** 老照片修复：降噪 → 白平衡 → 色调 → 锐化 */
export function applyRestore(
  source: HTMLCanvasElement,
  settings: RestoreSettings,
): HTMLCanvasElement {
  if (isRestoreIdentity(settings)) return source
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return source
  ctx.drawImage(source, 0, 0)

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = image.data

  if (settings.denoise > 0) {
    denoiseRestore(data, canvas.width, canvas.height, settings.denoise)
  }
  if (settings.whiteBalance > 0) {
    applyRestoreWhiteBalance(data, settings.whiteBalance)
  }
  applyRestoreTone(data, canvas.width, canvas.height, settings)

  ctx.putImageData(image, 0, 0)

  if (settings.sharpen > 0) {
    applyRestoreSharpen(canvas, ctx, settings.sharpen)
  }

  return canvas
}

/** 解析 #rrggbb 颜色 */
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const n = Number.parseInt(match[1], 16)
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff }
}

/**
 * 本地抠图：YCbCr 色度距离 + 软边过渡 + 边缘去溢色。
 * 相比直接比较 RGB，YCbCr 对光照变化更稳，能减少背景残留和彩色边缘。
 */
export function applyCutout(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cutout: CutoutSettings,
): void {
  const target = hexToRgb(cutout.color)
  if (!target) return
  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data

  const targetY = 0.299 * target.r + 0.587 * target.g + 0.114 * target.b
  const targetCb = -0.168736 * target.r - 0.331264 * target.g + 0.5 * target.b + 128
  const targetCr = 0.5 * target.r - 0.418688 * target.g - 0.081312 * target.b + 128
  const targetChroma = Math.hypot(targetCb - 128, targetCr - 128)
  // 中性背景（白/灰/黑）更依赖亮度，彩色背景更依赖色度
  const lumaWeight = targetChroma < 24 ? 0.85 : 0.25

  const threshold = (cutout.tolerance / 100) * 220
  const feather = Math.max(0.001, (cutout.feather / 100) * 90)
  const spillStrength = targetChroma > 28 ? 0.75 : 0
  const dominant =
    target.r >= target.g && target.r >= target.b
      ? 0
      : target.g >= target.b
        ? 1
        : 2

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const y = 0.299 * r + 0.587 * g + 0.114 * b
    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 128
    const cr = 0.5 * r - 0.418688 * g - 0.081312 * b + 128
    const chromaDistance = Math.hypot(cb - targetCb, cr - targetCr)
    const distance = Math.hypot(chromaDistance, (y - targetY) * lumaWeight)

    if (distance <= threshold) {
      data[i + 3] = 0
      continue
    }
    if (distance >= threshold + feather) continue

    const t = (distance - threshold) / feather
    const soft = t * t * (3 - 2 * t)
    data[i + 3] = Math.round(data[i + 3] * soft)

    // 半透明边缘沿背景主色方向压掉溢色（类似绿幕 despill）
    if (spillStrength > 0 && soft < 0.98) {
      const c0 = dominant
      const c1 = (dominant + 1) % 3
      const c2 = (dominant + 2) % 3
      const channels = [r, g, b]
      const limit = Math.max(channels[c1], channels[c2])
      if (channels[c0] > limit) {
        const despilled = limit + (channels[c0] - limit) * (1 - spillStrength * (1 - soft))
        channels[c0] = Math.min(channels[c0], despilled)
        data[i + c0] = channels[c0]
      }
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** 调色默认值（保持原样） */
export const DEFAULT_COLOR_ADJUSTMENTS: ColorAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  vibrance: 0,
  exposure: 0,
  hue: 0,
  noise: 0,
  balance: 0,
  sepia: 0,
  sharpen: 0,
  blur: 0,
}

/** 是否与原图一致（无需调色） */
export function isColorIdentity(color: ColorAdjustments): boolean {
  return (
    color.brightness === 100 &&
    color.contrast === 100 &&
    color.saturation === 100 &&
    color.vibrance === 0 &&
    color.exposure === 0 &&
    color.hue === 0 &&
    color.noise === 0 &&
    color.balance === 0 &&
    color.sepia === 0 &&
    color.sharpen === 0 &&
    color.blur === 0
  )
}

/** 构建 Canvas 调色滤镜（曝光按 ±2 档换算为亮度倍数） */
export function buildColorFilter(color: ColorAdjustments): string {
  const parts: string[] = []
  const exposureFactor = Math.pow(2, color.exposure / 50)
  const brightness = (color.brightness / 100) * exposureFactor
  if (brightness !== 1) parts.push(`brightness(${(brightness * 100).toFixed(2)}%)`)
  if (color.contrast !== 100) parts.push(`contrast(${color.contrast}%)`)
  if (color.saturation !== 100) parts.push(`saturate(${color.saturation}%)`)
  if (color.hue !== 0) parts.push(`hue-rotate(${color.hue}deg)`)
  if (color.sepia !== 0) parts.push(`sepia(${color.sepia}%)`)
  return parts.join(' ')
}

/** 基于坐标的确定性噪点值（0~1），保证预览重绘时颗粒稳定 */
function noiseValue(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

/** 像素级处理：锐化 → 鲜艳度 → 噪点（单次读写像素） */
function applyPixelAdjustments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: ColorAdjustments,
): void {
  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data
  // 锐化需要未处理的像素做邻域采样
  const source = color.sharpen > 0 ? new Uint8ClampedArray(data) : null
  const sharpenAmount = (color.sharpen / 100) * 0.6
  const vibranceStrength = color.vibrance / 100
  const noiseAmount = (color.noise / 100) * 35

  for (let y = 0; y < height; y++) {
    const row = y * width
    const rowUp = Math.max(0, y - 1) * width
    const rowDown = Math.min(height - 1, y + 1) * width
    for (let x = 0; x < width; x++) {
      const i = (row + x) * 4
      let r = data[i]
      let g = data[i + 1]
      let b = data[i + 2]

      if (source) {
        const xm = Math.max(0, x - 1)
        const xp = Math.min(width - 1, x + 1)
        const iL = (row + xm) * 4
        const iR = (row + xp) * 4
        const iT = (rowUp + x) * 4
        const iB = (rowDown + x) * 4
        r =
          source[i] * (1 + 4 * sharpenAmount) -
          sharpenAmount * (source[iL] + source[iR] + source[iT] + source[iB])
        g =
          source[i + 1] * (1 + 4 * sharpenAmount) -
          sharpenAmount * (source[iL + 1] + source[iR + 1] + source[iT + 1] + source[iB + 1])
        b =
          source[i + 2] * (1 + 4 * sharpenAmount) -
          sharpenAmount * (source[iL + 2] + source[iR + 2] + source[iT + 2] + source[iB + 2])
      }

      if (vibranceStrength !== 0) {
        const max = Math.max(r, g, b)
        const min = Math.min(r, g, b)
        const saturation = max === 0 ? 0 : (max - min) / max
        const factor = 1 + vibranceStrength * (1 - saturation)
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        r = lum + (r - lum) * factor
        g = lum + (g - lum) * factor
        b = lum + (b - lum) * factor
      }

      if (noiseAmount !== 0) {
        const n = (noiseValue(x, y) - 0.5) * 2 * noiseAmount
        r += n
        g += n
        b += n
      }

      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** 将图像按调色参数绘制到目标上下文（滤镜 + 模糊 + 像素级调整 + 色彩平衡） */
export function drawColorAdjusted(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  color: ColorAdjustments,
): void {
  ctx.save()
  const filter = buildColorFilter(color)
  ctx.filter = filter || 'none'
  ctx.drawImage(source, 0, 0, width, height)
  ctx.restore()

  // 模糊：先绘制到临时画布再叠加，避免边缘采样透明导致发虚/发黑
  if (color.blur > 0) {
    const blurPx = Math.max(0.5, (color.blur / 100) * (width * 0.01))
    const temp = document.createElement('canvas')
    temp.width = width
    temp.height = height
    const tctx = temp.getContext('2d')
    if (tctx) {
      tctx.filter = `blur(${blurPx}px)`
      tctx.drawImage(ctx.canvas, 0, 0)
      ctx.drawImage(temp, 0, 0)
    }
  }

  if (color.sharpen !== 0 || color.vibrance !== 0 || color.noise !== 0) {
    applyPixelAdjustments(ctx, width, height, color)
  }

  // 色彩平衡：负值偏冷（青），正值偏暖（红）
  if (color.balance !== 0) {
    const alpha = (Math.abs(color.balance) / 100) * 0.3
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle =
      color.balance > 0 ? `rgba(255, 70, 50, ${alpha})` : `rgba(60, 200, 255, ${alpha})`
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}

/** 生成调色后的新画布（原画布保持不变） */
export function applyColorAdjustments(
  source: HTMLCanvasElement,
  color: ColorAdjustments,
): HTMLCanvasElement {
  if (isColorIdentity(color)) return source
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', {
    willReadFrequently: color.vibrance !== 0 || color.noise !== 0 || color.sharpen !== 0,
  })
  if (!ctx) return source
  drawColorAdjusted(ctx, source, canvas.width, canvas.height, color)
  return canvas
}

/** 水印渲染参数（已解析，图片水印需提供解码后的图片） */
export interface WatermarkRenderOptions {
  type: 'text' | 'image'
  text: string
  sizePercent: number
  color: string
  opacity: number
  positions: WatermarkPosition[]
  /** 自定义锚点（0~1，水印中心在可用区域内的比例），优先于 positions */
  anchors?: { x: number; y: number }[]
  /** 不规则水印：忽略位置选择，随机位置与随机旋转 */
  irregular?: boolean
  /** 自定义随机数源（预览传入固定种子以保持布局稳定） */
  random?: () => number
  rotation: number
  image?: HTMLImageElement | null
}

/** 不规则水印的随机数量 */
const IRREGULAR_WATERMARK_COUNT = 12

/** 随机旋转角度（-180°~180°） */
function randomRotation(random: () => number): number {
  return ((random() * 360 - 180) * Math.PI) / 180
}

/** 随机颜色（高饱和、中等亮度，保证可见） */
function randomColor(random: () => number): string {
  return `hsl(${Math.round(random() * 360)} 75% 60%)`
}

/** 在画布可放置范围内随机取点 */
function randomAnchor(
  canvasWidth: number,
  canvasHeight: number,
  itemWidth: number,
  itemHeight: number,
  margin: number,
  random: () => number,
): { x: number; y: number } {
  const rangeX = Math.max(0, canvasWidth - 2 * margin - itemWidth)
  const rangeY = Math.max(0, canvasHeight - 2 * margin - itemHeight)
  return {
    x: margin + itemWidth / 2 + random() * rangeX,
    y: margin + itemHeight / 2 + random() * rangeY,
  }
}

/** 位置在横/纵方向的比例（0 = 起始边，1 = 结束边） */
function positionFraction(position: WatermarkPosition): { x: number; y: number } {
  const x = position.endsWith('center-left')
    ? 1 / 3
    : position.endsWith('center-right')
      ? 2 / 3
      : position.endsWith('left')
        ? 0
        : position.endsWith('right')
          ? 1
          : 0.5
  const y = position.startsWith('top') ? 0 : position.startsWith('bottom') ? 1 : 0.5
  return { x, y }
}

/** 计算水印在 4×3 位置网格中的中心点 */
function watermarkAnchor(
  canvasWidth: number,
  canvasHeight: number,
  itemWidth: number,
  itemHeight: number,
  margin: number,
  position: WatermarkPosition,
): { x: number; y: number } {
  const { x: fx, y: fy } = positionFraction(position)
  const startX = margin + itemWidth / 2
  const endX = canvasWidth - margin - itemWidth / 2
  const startY = margin + itemHeight / 2
  const endY = canvasHeight - margin - itemHeight / 2
  return {
    x: startX + (endX - startX) * fx,
    y: startY + (endY - startY) * fy,
  }
}

/** 在画布上绘制水印（文字或图片） */
export function drawWatermark(canvas: HTMLCanvasElement, options: WatermarkRenderOptions) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const margin = Math.max(4, Math.round(canvas.width * 0.03))
  const angle = (options.rotation * Math.PI) / 180
  const rand = options.random ?? Math.random

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, options.opacity))

  if (options.type === 'text') {
    const text = options.text.trim()
    if (!text) {
      ctx.restore()
      return
    }
    const fontSize = Math.max(8, Math.round((canvas.width * options.sizePercent) / 100))
    ctx.font = `600 ${fontSize}px -apple-system, "Microsoft YaHei", "PingFang SC", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const textWidth = ctx.measureText(text).width
    const count =
      options.anchors?.length ?? (options.irregular ? IRREGULAR_WATERMARK_COUNT : options.positions.length)
    for (let i = 0; i < count; i++) {
      let x: number
      let y: number
      if (options.anchors) {
        const anchor = options.anchors[i]
        x =
          margin +
          textWidth / 2 +
          anchor.x * Math.max(0, canvas.width - 2 * margin - textWidth)
        y =
          margin +
          fontSize / 2 +
          anchor.y * Math.max(0, canvas.height - 2 * margin - fontSize)
      } else if (options.irregular) {
        ;({ x, y } = randomAnchor(canvas.width, canvas.height, textWidth, fontSize, margin, rand))
      } else {
        ;({ x, y } = watermarkAnchor(
          canvas.width,
          canvas.height,
          textWidth,
          fontSize,
          margin,
          options.positions[i],
        ))
      }
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(options.irregular ? randomRotation(rand) : angle)
      ctx.fillStyle = options.irregular ? randomColor(rand) : options.color
      ctx.fillText(text, 0, 0)
      ctx.restore()
    }
  } else {
    const img = options.image
    if (!img || img.naturalWidth === 0) {
      ctx.restore()
      return
    }
    const width = Math.max(8, Math.round((canvas.width * options.sizePercent) / 100))
    const height = Math.max(1, Math.round(width * (img.naturalHeight / img.naturalWidth)))
    const count =
      options.anchors?.length ?? (options.irregular ? IRREGULAR_WATERMARK_COUNT : options.positions.length)
    for (let i = 0; i < count; i++) {
      let x: number
      let y: number
      if (options.anchors) {
        const anchor = options.anchors[i]
        x = margin + width / 2 + anchor.x * Math.max(0, canvas.width - 2 * margin - width)
        y = margin + height / 2 + anchor.y * Math.max(0, canvas.height - 2 * margin - height)
      } else if (options.irregular) {
        ;({ x, y } = randomAnchor(canvas.width, canvas.height, width, height, margin, rand))
      } else {
        ;({ x, y } = watermarkAnchor(
          canvas.width,
          canvas.height,
          width,
          height,
          margin,
          options.positions[i],
        ))
      }
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(options.irregular ? randomRotation(rand) : angle)
      ctx.drawImage(img, -width / 2, -height / 2, width, height)
      ctx.restore()
    }
  }

  ctx.restore()
}

function checkCancelled(options?: ProcessOptions) {
  if (options?.shouldCancel?.()) throw new ProcessCancelledError()
}

/** 解码图片文件为 HTMLImageElement */
export function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = url
  })
}

/** HEIC/HEIF 转换为 JPEG Blob（浏览器原生无法解码 HEIC） */
export async function convertHeicToJpeg(file: Blob): Promise<Blob> {
  const { default: heic2any } = await import('heic2any')
  const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
  const blob = Array.isArray(result) ? result[0] : result
  if (!blob) throw new Error('HEIC 转换失败')
  return blob
}

/** 计算旋转任意角度后的外接矩形尺寸 */
function getRotatedSize(width: number, height: number, rotate: number) {
  const rad = (rotate * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  }
}

/** 计算缩放后的尺寸 */
function getScaledSize(
  width: number,
  height: number,
  settings: ProcessSettings,
): { width: number; height: number } {
  const { resizeMode, percent, width: targetW, height: targetH, maxSide, lockAspect } = settings
  const aspect = width / height

  switch (resizeMode) {
    case 'original':
      return { width, height }
    case 'percent': {
      const scale = Math.max(1, Math.min(100, percent)) / 100
      return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      }
    }
    case 'width': {
      const w = Math.max(1, Math.round(targetW))
      return lockAspect ? { width: w, height: Math.round(w / aspect) } : { width: w, height }
    }
    case 'height': {
      const h = Math.max(1, Math.round(targetH))
      return lockAspect ? { width: Math.round(h * aspect), height: h } : { width, height: h }
    }
    case 'dimensions': {
      const w = Math.max(1, Math.round(targetW))
      const h = Math.max(1, Math.round(targetH))
      // 锁定宽高比时以宽度为准，高度按原比例计算
      return lockAspect
        ? { width: w, height: Math.max(1, Math.round(w / aspect)) }
        : { width: w, height: h }
    }
    case 'maxSide': {
      const max = Math.max(1, Math.round(maxSide))
      const currentMax = Math.max(width, height)
      if (currentMax <= max) return { width, height }
      const scale = max / currentMax
      return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      }
    }
  }
}

/** 限制输出尺寸在安全范围内（超大图内存保护） */
function clampSize(width: number, height: number): { width: number; height: number } {
  let scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  if (width * height * scale * scale > MAX_AREA) {
    scale = Math.sqrt(MAX_AREA / (width * height))
  }
  if (scale >= 1) return { width, height }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** 把图片旋转并绘制到指定尺寸的 Canvas */
function drawRotated(
  img: HTMLImageElement,
  rotate: ProcessSettings['rotate'],
  size: { width: number; height: number },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')

  if (rotate % 90 === 0) {
    // 直角旋转：按目标尺寸精确绘制（允许宽高独立指定时拉伸）
    ctx.save()
    ctx.translate(size.width / 2, size.height / 2)
    ctx.rotate((rotate * Math.PI) / 180)

    const drawSize =
      rotate === 90 || rotate === 270
        ? { width: size.height, height: size.width }
        : { width: size.width, height: size.height }

    ctx.drawImage(img, -drawSize.width / 2, -drawSize.height / 2, drawSize.width, drawSize.height)
    ctx.restore()
  } else {
    // 任意角度：按外接矩形等比缩放绘制，空白角填充白色（避免 JPEG 透明区变黑）
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size.width, size.height)

    const rotated = getRotatedSize(img.naturalWidth, img.naturalHeight, rotate)
    const scale = rotated.width > 0 ? size.width / rotated.width : 1
    const drawW = img.naturalWidth * scale
    const drawH = img.naturalHeight * scale

    ctx.save()
    ctx.translate(size.width / 2, size.height / 2)
    ctx.rotate((rotate * Math.PI) / 180)
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
    ctx.restore()
  }

  return canvas
}

/** 用 Pica 做高质量缩放 */
async function highQualityResize(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  const target = document.createElement('canvas')
  target.width = targetWidth
  target.height = targetHeight

  const pica = new Pica({ features: ['js', 'wasm', 'cib'] })
  await pica.resize(source, target, {
    quality: 3, // 最高质量（lanczos3）
    unsharpAmount: 80,
    unsharpRadius: 0.6,
    unsharpThreshold: 2,
  })
  return target
}

/** 缩放：优先 Pica，失败时降级为 Canvas 双线性缩放（容错） */
async function resizeWithFallback(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  if (source.width === targetWidth && source.height === targetHeight) return source
  if (source.width === 0 || source.height === 0) return source

  try {
    return await highQualityResize(source, targetWidth, targetHeight)
  } catch {
    const target = document.createElement('canvas')
    target.width = targetWidth
    target.height = targetHeight
    const ctx = target.getContext('2d')
    if (!ctx) throw new Error('缩放失败')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight)
    return target
  }
}

/**
 * Canvas → Blob：JPEG/WebP/PNG 使用 Squoosh 同款 WASM 编码器
 * （MozJPEG / libwebp / OxiPNG），失败时回退到浏览器 Canvas 编码。
 */
async function encodeCanvasWithSquoosh(
  canvas: HTMLCanvasElement,
  format: string,
  quality: number,
): Promise<Blob | null> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const qualityPercent = Math.max(1, Math.min(100, Math.round(quality * 100)))

  if (format === 'image/jpeg') {
    const { encode } = await import('@jsquash/jpeg')
    const buffer = await encode(imageData, {
      quality: qualityPercent,
      progressive: true,
      optimize_coding: true,
      auto_subsample: true,
      chroma_subsample: 2,
    })
    return new Blob([buffer], { type: 'image/jpeg' })
  }

  if (format === 'image/webp') {
    const { encode } = await import('@jsquash/webp')
    const buffer = await encode(imageData, {
      quality: qualityPercent,
      method: 4,
      alpha_quality: 100,
    })
    return new Blob([buffer], { type: 'image/webp' })
  }

  if (format === 'image/png') {
    const { optimise } = await import('@jsquash/oxipng')
    const buffer = await optimise(imageData, { level: 3, optimiseAlpha: false })
    return new Blob([buffer], { type: 'image/png' })
  }

  return null
}

/** Canvas → Blob（按目标格式与质量导出；格式不支持时降级为 JPEG） */
function canvasToBlob(canvas: HTMLCanvasElement, format: string, quality: number): Promise<Blob> {
  return encodeCanvasWithSquoosh(canvas, format, quality)
    .catch(() => null)
    .then((encoded) => {
      if (encoded) return encoded
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob)
              return
            }
            // 目标格式不受支持（如部分浏览器的 WebP）时降级为 JPEG
            if (format !== 'image/jpeg') {
              canvas.toBlob(
                (fallback) => {
                  if (fallback) resolve(fallback)
                  else reject(new Error('图片导出失败'))
                },
                'image/jpeg',
                quality,
              )
            } else {
              reject(new Error('图片导出失败'))
            }
          },
          format,
          format === 'image/png' ? undefined : quality,
        )
      })
    })
}

/** Canvas → BMP Blob（24 位无压缩，自写编码器） */
function canvasToBmp(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  const { width, height } = canvas
  const data = ctx.getImageData(0, 0, width, height).data

  const rowSize = Math.floor((24 * width + 31) / 32) * 4
  const pixelSize = rowSize * height
  const fileSize = 54 + pixelSize
  const buffer = new ArrayBuffer(fileSize)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  // BMP 文件头
  bytes[0] = 0x42 // 'B'
  bytes[1] = 0x4d // 'M'
  view.setUint32(2, fileSize, true)
  view.setUint32(10, 54, true) // 像素数据偏移
  // BITMAPINFOHEADER
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true) // 正数 = 自下而上
  view.setUint16(26, 1, true) // planes
  view.setUint16(28, 24, true) // 每像素位数
  view.setUint32(34, pixelSize, true)

  // 像素数据：BGR 顺序，自下而上，行末 4 字节对齐
  let offset = 54
  for (let y = height - 1; y >= 0; y--) {
    const rowStart = y * width * 4
    for (let x = 0; x < width; x++) {
      const i = rowStart + x * 4
      bytes[offset++] = data[i + 2]
      bytes[offset++] = data[i + 1]
      bytes[offset++] = data[i]
    }
    offset += rowSize - width * 3
  }

  return new Blob([buffer], { type: 'image/bmp' })
}

/** Canvas → AVIF Blob（WASM 编码器，按需懒加载） */
async function canvasToAvif(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { encode } = await import('@jsquash/avif')
  const buffer = await encode(imageData, {
    quality: Math.round(Math.min(1, Math.max(0.01, quality)) * 100),
    speed: 6,
  })
  return new Blob([buffer], { type: 'image/avif' })
}

/** ICO 内嵌尺寸 */
export const ICO_SIZES = [16, 32, 48, 64, 128, 256]

/** Canvas → ICO Blob（PNG 压缩图标，等比居中不拉伸；支持多尺寸） */
async function canvasToIco(canvas: HTMLCanvasElement, icoSizes: number[]): Promise<Blob> {
  const valid = icoSizes.filter((s) => ICO_SIZES.includes(s))
  const sizes = (valid.length ? valid : ICO_SIZES).slice().sort((a, b) => a - b)
  const entries: { size: number; data: Uint8Array }[] = []
  for (const size of sizes) {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('无法创建 Canvas 上下文')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const scale = Math.min(size / canvas.width, size / canvas.height)
    const w = Math.max(1, Math.round(canvas.width * scale))
    const h = Math.max(1, Math.round(canvas.height * scale))
    ctx.drawImage(canvas, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h)
    const blob = await canvasToBlob(c, 'image/png', 1)
    entries.push({ size, data: new Uint8Array(await blob.arrayBuffer()) })
  }

  const headerSize = 6 + entries.length * 16
  const total = entries.reduce((sum, e) => sum + e.data.length, headerSize)
  const buffer = new ArrayBuffer(total)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  // ICONDIR
  view.setUint16(0, 0, true) // reserved
  view.setUint16(2, 1, true) // type: icon
  view.setUint16(4, entries.length, true)

  // ICONDIRENTRY + 图像数据
  let offset = headerSize
  let dir = 6
  for (const entry of entries) {
    bytes[dir] = entry.size >= 256 ? 0 : entry.size // 宽（0 表示 256）
    bytes[dir + 1] = entry.size >= 256 ? 0 : entry.size // 高
    view.setUint16(dir + 4, 1, true) // planes
    view.setUint16(dir + 6, 32, true) // 每像素位数
    view.setUint32(dir + 8, entry.data.length, true)
    view.setUint32(dir + 12, offset, true)
    bytes.set(entry.data, offset)
    offset += entry.data.length
    dir += 16
  }

  return new Blob([buffer], { type: 'image/x-icon' })
}

/** Canvas → GIF Blob（静态单帧，256 色调色板，按需懒加载 gifenc） */
async function canvasToGif(canvas: HTMLCanvasElement): Promise<Blob> {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
  const palette = quantize(imageData.data, 256)
  const index = applyPalette(imageData.data, palette)
  const gif = GIFEncoder()
  gif.writeFrame(index, canvas.width, canvas.height, { palette })
  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}

/** Canvas → TIFF Blob（无损，按需懒加载 UTIF） */
async function canvasToTiff(canvas: HTMLCanvasElement): Promise<Blob> {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { default: UTIF } = await import('utif')
  const buffer = UTIF.encodeImage(imageData.data, canvas.width, canvas.height)
  return new Blob([buffer], { type: 'image/tiff' })
}

/** 将单个尺寸的 PNG 数据封装为单条目 ICO */
function pngToSingleIco(png: Uint8Array, size: number): Blob {
  const headerSize = 6 + 16
  const buffer = new ArrayBuffer(headerSize + png.length)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  view.setUint16(0, 0, true) // reserved
  view.setUint16(2, 1, true) // type: icon
  view.setUint16(4, 1, true) // 条目数
  bytes[6] = size >= 256 ? 0 : size // 宽
  bytes[7] = size >= 256 ? 0 : size // 高
  view.setUint16(10, 1, true) // planes
  view.setUint16(12, 32, true) // 每像素位数
  view.setUint32(14, png.length, true)
  view.setUint32(18, headerSize, true)
  bytes.set(png, headerSize)

  return new Blob([buffer], { type: 'image/x-icon' })
}

/** 从多尺寸 ICO Blob 中拆出各尺寸的独立单条目 ICO */
export async function splitIcoBySize(blob: Blob): Promise<{ size: number; blob: Blob }[]> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  if (buf.length < 6) return []
  const view = new DataView(buf.buffer)
  const count = view.getUint16(4, true)
  const parts: { size: number; blob: Blob }[] = []
  for (let i = 0; i < count; i++) {
    const dir = 6 + i * 16
    const size = buf[dir] || 256 // 0 表示 256
    const dataSize = view.getUint32(dir + 8, true)
    const offset = view.getUint32(dir + 12, true)
    const data = buf.slice(offset, offset + dataSize)
    // 仅处理 PNG 压缩条目（本项目编码器产物）
    if (data[0] === 0x89 && data[1] === 0x50) {
      parts.push({ size, blob: pngToSingleIco(data, size) })
    }
  }
  return parts
}

/** 按目标格式导出 Blob */
async function exportCanvas(
  canvas: HTMLCanvasElement,
  format: ConcreteFormat,
  quality: number,
  icoSizes: number[],
): Promise<Blob> {
  switch (format) {
    case 'image/bmp':
      return canvasToBmp(canvas)
    case 'image/avif':
      return canvasToAvif(canvas, quality)
    case 'image/gif':
      return canvasToGif(canvas)
    case 'image/tiff':
      return canvasToTiff(canvas)
    case 'image/x-icon':
      return canvasToIco(canvas, icoSizes)
    default:
      return canvasToBlob(canvas, format, quality)
  }
}

export interface ProcessResult {
  blob: Blob
  width: number
  height: number
}

/** 处理一张图片：旋转 + 缩放（Pica）→ 导出 Blob，支持进度回调与取消 */
/** 合并多张图片为动图 GIF（统一宽度，按帧间隔循环播放） */
export async function encodeGifImages(
  images: HTMLImageElement[],
  options: GifSettings,
): Promise<Blob> {
  if (!images.length) throw new Error('没有可合并的图片')
  const naturalWidth = Math.max(...images.map((img) => img.naturalWidth))
  const targetWidth = Math.min(
    1200,
    Math.max(1, Math.round(options.width > 0 ? options.width : naturalWidth)),
  )
  const sizes = images.map((img) => ({
    w: targetWidth,
    h: Math.max(1, Math.round((img.naturalHeight * targetWidth) / img.naturalWidth)),
  }))
  const canvasHeight = Math.max(...sizes.map((s) => s.h))
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
  const gif = GIFEncoder()
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    const { w, h } = sizes[i]
    const frame = document.createElement('canvas')
    frame.width = targetWidth
    frame.height = canvasHeight
    const ctx = frame.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('无法创建 Canvas 上下文')
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, targetWidth, canvasHeight)

    const source = document.createElement('canvas')
    source.width = img.naturalWidth
    source.height = img.naturalHeight
    const sctx = source.getContext('2d')
    if (sctx) {
      sctx.drawImage(img, 0, 0)
      const scaled = await resizeWithFallback(source, w, h)
      ctx.drawImage(scaled, 0, Math.round((canvasHeight - h) / 2))
    }

    const imageData = ctx.getImageData(0, 0, targetWidth, canvasHeight)
    const colorCount = [64, 128, 256].includes(options.colors) ? options.colors : 256
    const palette = quantize(imageData.data, colorCount)
    const index = applyPalette(imageData.data, palette)
    gif.writeFrame(index, targetWidth, canvasHeight, {
      palette,
      delay: Math.max(20, Math.round(options.delay)),
      repeat: i === 0 ? (options.loop ? 0 : -1) : undefined,
    })
  }
  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}

/** 拼接多张图片为一张长图（垂直/水平），超限时等比缩小 */
export async function stitchImages(
  images: HTMLImageElement[],
  options: StitchSettings,
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!images.length) throw new Error('没有可拼接的图片')
  const vertical = options.direction === 'vertical'
  const baseGap = Math.max(0, Math.round(options.gap))
  const target = vertical
    ? Math.max(...images.map((img) => img.naturalWidth))
    : Math.max(...images.map((img) => img.naturalHeight))

  const measure = (size: number, gap: number) => {
    const sizes = images.map((img) => {
      if (vertical) {
        return {
          w: size,
          h: Math.max(1, Math.round((img.naturalHeight * size) / img.naturalWidth)),
        }
      }
      return {
        w: Math.max(1, Math.round((img.naturalWidth * size) / img.naturalHeight)),
        h: size,
      }
    })
    const main =
      sizes.reduce((sum, s) => sum + (vertical ? s.h : s.w), 0) +
      gap * Math.max(0, images.length - 1)
    return { sizes, width: vertical ? size : main, height: vertical ? main : size }
  }

  let layout = measure(target, baseGap)
  const scale = Math.min(
    1,
    MAX_SIDE / layout.width,
    MAX_SIDE / layout.height,
    Math.sqrt(MAX_AREA / (layout.width * layout.height)),
  )
  if (scale < 1) {
    layout = measure(Math.max(1, Math.floor(target * scale)), Math.round(baseGap * scale))
  }

  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  ctx.fillStyle = options.background
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const gap = scale < 1 ? Math.round(baseGap * scale) : baseGap
  let offset = 0
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    const { w, h } = layout.sizes[i]
    const source = document.createElement('canvas')
    source.width = img.naturalWidth
    source.height = img.naturalHeight
    const sctx = source.getContext('2d')
    if (!sctx) continue
    sctx.drawImage(img, 0, 0)
    const scaled = await resizeWithFallback(source, w, h)
    if (vertical) {
      ctx.drawImage(scaled, 0, offset)
      offset += h + gap
    } else {
      ctx.drawImage(scaled, offset, 0)
      offset += w + gap
    }
  }

  const blob = await canvasToBlob(canvas, options.format, options.quality)
  return { blob, width: canvas.width, height: canvas.height }
}

/** 按预设画框输出：等比缩放后裁剪填充，或完整显示并留白居中 */
async function renderPresetFrame(
  img: HTMLImageElement,
  rotate: number,
  frame: PresetFrame,
  options: ProcessOptions | undefined,
  report: (percent: number, stage: string) => void,
): Promise<HTMLCanvasElement> {
  const rotatedSize = getRotatedSize(img.naturalWidth, img.naturalHeight, rotate)
  report(20, 'stage.drawing')
  checkCancelled(options)
  const rotated = drawRotated(img, rotate, rotatedSize)

  const cover = frame.fit === 'cover'
  const scale = cover
    ? Math.max(frame.width / rotatedSize.width, frame.height / rotatedSize.height)
    : Math.min(frame.width / rotatedSize.width, frame.height / rotatedSize.height)
  const drawWidth = Math.max(1, Math.round(rotatedSize.width * scale))
  const drawHeight = Math.max(1, Math.round(rotatedSize.height * scale))

  report(40, 'stage.resizing')
  checkCancelled(options)
  const scaled = await resizeWithFallback(rotated, drawWidth, drawHeight)
  report(85, 'stage.resizing')

  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  if (!cover) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, frame.width, frame.height)
  }
  ctx.drawImage(
    scaled,
    Math.round((frame.width - drawWidth) / 2),
    Math.round((frame.height - drawHeight) / 2),
  )
  return canvas
}

export async function processImage(
  img: HTMLImageElement,
  settings: ResolvedSettings,
  options?: ProcessOptions,
): Promise<ProcessResult> {
  const report = (percent: number, stage: string) => options?.onProgress?.(percent, stage)

  checkCancelled(options)
  report(5, 'stage.preparing')

  const rotatedSize = getRotatedSize(img.naturalWidth, img.naturalHeight, settings.rotate)
  const scaled = getScaledSize(rotatedSize.width, rotatedSize.height, settings)
  const finalSize = clampSize(scaled.width, scaled.height)
  const needsResize =
    finalSize.width !== rotatedSize.width || finalSize.height !== rotatedSize.height

  let finalCanvas: HTMLCanvasElement
  if (options?.grid) {
    // 九宫格：按原图分辨率裁剪对应切片，不做旋转/缩放
    report(30, 'stage.splitting')
    checkCancelled(options)
    const { row, col, rows, cols } = options.grid
    const sx = Math.round((col * img.naturalWidth) / cols)
    const ex = Math.round(((col + 1) * img.naturalWidth) / cols)
    const sy = Math.round((row * img.naturalHeight) / rows)
    const ey = Math.round(((row + 1) * img.naturalHeight) / rows)
    const width = Math.max(1, ex - sx)
    const height = Math.max(1, ey - sy)
    finalCanvas = document.createElement('canvas')
    finalCanvas.width = width
    finalCanvas.height = height
    const ctx = finalCanvas.getContext('2d')
    if (!ctx) throw new Error('无法创建 Canvas 上下文')
    ctx.drawImage(img, sx, sy, width, height, 0, 0, width, height)
    report(85, 'stage.splitting')
  } else if (options?.frame) {
    finalCanvas = await renderPresetFrame(img, settings.rotate, options.frame, options, report)
  } else if (needsResize) {
    // 先按旋转后的原尺寸绘制，再用 Pica 高质量重采样到目标尺寸
    report(15, 'stage.drawing')
    checkCancelled(options)
    const rotatedOnly = drawRotated(img, settings.rotate, rotatedSize)

    report(35, 'stage.resizing')
    checkCancelled(options)
    finalCanvas = await resizeWithFallback(rotatedOnly, finalSize.width, finalSize.height)
    report(85, 'stage.resizing')
  } else {
    report(30, 'stage.drawing')
    checkCancelled(options)
    finalCanvas = drawRotated(img, settings.rotate, finalSize)
    report(85, 'stage.drawing')
  }

  // 老照片修复（在缩放完成后、抠图与调色前）
  if (options?.restore && !isRestoreIdentity(options.restore)) {
    report(85, 'stage.restoring')
    checkCancelled(options)
    finalCanvas = applyRestore(finalCanvas, options.restore)
  }

  // AI 人脸修复（只重建人脸，放在调色与水印前）
  if (options?.aiFaceRestore) {
    report(86, 'stage.aiRestore')
    checkCancelled(options)
    finalCanvas = await options.aiFaceRestore(
      finalCanvas,
      (fraction) => report(86 + fraction * 2, 'stage.aiRestore'),
      () => Boolean(options?.shouldCancel?.()),
    )
  }

  // 本地抠图（在缩放/切图完成后、调色与水印前）
  if (options?.cutout) {
    report(86, 'stage.cutout')
    checkCancelled(options)
    const ctx = finalCanvas.getContext('2d', { willReadFrequently: true })
    if (ctx) applyCutout(ctx, finalCanvas.width, finalCanvas.height, options.cutout)
  }

  // 调色（在缩放完成后、水印与导出前）
  if (options?.color && !isColorIdentity(options.color)) {
    report(86, 'stage.adjusting')
    checkCancelled(options)
    finalCanvas = applyColorAdjustments(finalCanvas, options.color)
  }

  // 水印绘制（在缩放完成后、导出前）
  if (options?.watermark) {
    report(88, 'stage.watermark')
    checkCancelled(options)
    drawWatermark(finalCanvas, options.watermark)
  }

  checkCancelled(options)
  report(90, 'stage.exporting')
  // ICO 编码尺寸：全尺寸开关优先，否则用勾选的具体尺寸
  const icoSizes = settings.icoFull
    ? ICO_SIZES
    : settings.icoSizes.length
      ? settings.icoSizes
      : ICO_SIZES
  const blob = await exportCanvas(finalCanvas, settings.format, settings.quality, icoSizes)
  report(100, 'stage.done')

  return { blob, width: finalCanvas.width, height: finalCanvas.height }
}
