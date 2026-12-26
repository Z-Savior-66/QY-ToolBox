import { describe, expect, it } from 'vitest'
import { PDFDocument, degrees } from 'pdf-lib'
import {
  MAX_SAVED_SIGNATURES,
  applyPdfSignatures,
  createPlacement,
  decodeDataUrl,
  getDisplayedPageSize,
  localDateString,
  movePlacement,
  normalizePageRotation,
  parseSavedSignatures,
  placementToDrawRect,
  placementToPreview,
  resizePlacement,
  type PdfPageGeometry,
  type SignaturePlacement,
} from '@/utils/pdfSignature'

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

/** 测试辅助：把 PDF 用户坐标（相对 CropBox 原点）映射到旋转后的显示页面坐标 */
function pdfToDisplay(geometry: PdfPageGeometry, u: number, v: number) {
  const { width, height, rotation } = geometry
  switch (rotation) {
    case 90:
      return { x: v, y: u }
    case 180:
      return { x: width - u, y: v }
    case 270:
      return { x: height - v, y: width - u }
    default:
      return { x: u, y: height - v }
  }
}

describe('normalizePageRotation', () => {
  it('把任意角度归一化为 0 / 90 / 180 / 270', () => {
    expect(normalizePageRotation(0)).toBe(0)
    expect(normalizePageRotation(90)).toBe(90)
    expect(normalizePageRotation(180)).toBe(180)
    expect(normalizePageRotation(270)).toBe(270)
    expect(normalizePageRotation(360)).toBe(0)
    expect(normalizePageRotation(450)).toBe(90)
    expect(normalizePageRotation(-90)).toBe(270)
    expect(normalizePageRotation(-180)).toBe(180)
    expect(normalizePageRotation(-270)).toBe(90)
    expect(normalizePageRotation(720)).toBe(0)
    expect(normalizePageRotation(Number.NaN)).toBe(0)
    expect(normalizePageRotation(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('getDisplayedPageSize', () => {
  it('90° / 270° 旋转时交换宽高，其余保持原尺寸', () => {
    expect(getDisplayedPageSize(595, 842, 0)).toEqual({ width: 595, height: 842 })
    expect(getDisplayedPageSize(595, 842, 90)).toEqual({ width: 842, height: 595 })
    expect(getDisplayedPageSize(595, 842, 180)).toEqual({ width: 595, height: 842 })
    expect(getDisplayedPageSize(595, 842, 270)).toEqual({ width: 842, height: 595 })
  })
})

describe('placementToPreview', () => {
  it('按缩放比例换算预览矩形', () => {
    expect(placementToPreview({ x: 10, y: 20, width: 100, height: 40 }, 1.5)).toEqual({
      left: 15,
      top: 30,
      width: 150,
      height: 60,
    })
    expect(placementToPreview({ x: 0, y: 0, width: 50, height: 25 }, 0.5)).toEqual({
      left: 0,
      top: 0,
      width: 25,
      height: 12.5,
    })
  })
})

describe('placementToDrawRect', () => {
  const placement: SignaturePlacement = { x: 30, y: 40, width: 50, height: 20 }
  const rotations = [0, 90, 180, 270] as const

  it('按页面旋转角给出对应的 PDF 用户坐标与旋转角', () => {
    const base = { x: 10, y: 20, width: 200, height: 300 }
    expect(placementToDrawRect({ ...base, rotation: 0 }, placement)).toEqual({
      x: 40,
      y: 260,
      width: 50,
      height: 20,
      rotate: 0,
    })
    expect(placementToDrawRect({ ...base, rotation: 90 }, placement)).toEqual({
      x: 70,
      y: 50,
      width: 50,
      height: 20,
      rotate: 90,
    })
    expect(placementToDrawRect({ ...base, rotation: 180 }, placement)).toEqual({
      x: 180,
      y: 80,
      width: 50,
      height: 20,
      rotate: 180,
    })
    expect(placementToDrawRect({ ...base, rotation: 270 }, placement)).toEqual({
      x: 150,
      y: 290,
      width: 50,
      height: 20,
      rotate: 270,
    })
  })

  it.each(rotations)('旋转 %i° 时绘制后的图片四角与预览矩形一致', (rotation) => {
    const geometry: PdfPageGeometry = { x: 15, y: 25, width: 200, height: 300, rotation }
    const target: SignaturePlacement = { x: 30, y: 40, width: 50, height: 20 }
    const draw = placementToDrawRect(geometry, target)
    const rad = (draw.rotate * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const localCorners = [
      [0, 0],
      [draw.width, 0],
      [draw.width, draw.height],
      [0, draw.height],
    ]
    const mapped = localCorners.map(([lx, ly]) => {
      const rx = lx * cos - ly * sin
      const ry = lx * sin + ly * cos
      return pdfToDisplay(geometry, draw.x + rx - geometry.x, draw.y + ry - geometry.y)
    })
    const xs = mapped.map((point) => point.x)
    const ys = mapped.map((point) => point.y)
    expect(Math.min(...xs)).toBeCloseTo(target.x, 6)
    expect(Math.max(...xs)).toBeCloseTo(target.x + target.width, 6)
    expect(Math.min(...ys)).toBeCloseTo(target.y, 6)
    expect(Math.max(...ys)).toBeCloseTo(target.y + target.height, 6)
  })
})

describe('createPlacement', () => {
  it('默认按页面宽度比例创建居中签名并保持宽高比', () => {
    const placement = createPlacement(600, 800, 300, 150)
    expect(placement.width).toBeCloseTo(168, 6)
    expect(placement.height).toBeCloseTo(84, 6)
    expect(placement.x).toBeCloseTo((600 - 168) / 2, 6)
    expect(placement.y).toBeCloseTo((800 - 84) / 2, 6)
    expect(placement.width / placement.height).toBeCloseTo(2, 6)
  })

  it('过高的图片受最大高度比例限制', () => {
    const placement = createPlacement(600, 800, 100, 400)
    expect(placement.height).toBeCloseTo(320, 6)
    expect(placement.width).toBeCloseTo(80, 6)
    expect(placement.x).toBeCloseTo(260, 6)
    expect(placement.y).toBeCloseTo(240, 6)
  })

  it('支持自定义参数，宽度不小于最小宽度且不超出页面', () => {
    const wide = createPlacement(300, 400, 100, 10, { widthRatio: 1.5, maxHeightRatio: 1 })
    expect(wide.width).toBeCloseTo(300, 6)
    expect(wide.x).toBeCloseTo(0, 6)
    expect(wide.width).toBeLessThanOrEqual(300)

    const tiny = createPlacement(20, 20, 100, 50, {
      widthRatio: 0.1,
      minWidth: 40,
      maxHeightRatio: 1,
    })
    expect(tiny.width).toBeCloseTo(20, 6)
    expect(tiny.height).toBeCloseTo(10, 6)
    expect(tiny.x).toBeCloseTo(0, 6)
  })

  it('页面尺寸无效时返回零矩形', () => {
    expect(createPlacement(0, 800, 100, 50)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(createPlacement(600, -1, 100, 50)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
  })
})

describe('movePlacement', () => {
  const origin: SignaturePlacement = { x: 10, y: 20, width: 100, height: 50 }

  it('按位移移动签名且不改变尺寸', () => {
    expect(movePlacement(origin, 20, 30, 595, 842)).toEqual({
      x: 30,
      y: 50,
      width: 100,
      height: 50,
    })
  })

  it('把签名限制在页面范围内', () => {
    expect(movePlacement(origin, 10000, 10000, 595, 842)).toEqual({
      x: 495,
      y: 792,
      width: 100,
      height: 50,
    })
    expect(movePlacement(origin, -1000, -1000, 595, 842)).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    })
  })

  it('忽略非有限位移', () => {
    expect(movePlacement(origin, Number.NaN, Number.POSITIVE_INFINITY, 595, 842)).toEqual(origin)
  })
})

describe('resizePlacement', () => {
  const origin: SignaturePlacement = { x: 100, y: 100, width: 100, height: 50 }
  const base = { pageWidth: 595, pageHeight: 842 }

  it('拖动右下角等比放大并保持左上角固定', () => {
    const next = resizePlacement(origin, 'se', { x: 300, y: 200 }, base)
    expect(next).toEqual({ x: 100, y: 100, width: 200, height: 100 })
  })

  it('四个角分别以对角为锚点缩放', () => {
    const nw = resizePlacement(origin, 'nw', { x: 50, y: 75 }, base)
    expect(nw).toEqual({ x: 50, y: 75, width: 150, height: 75 })

    const ne = resizePlacement(origin, 'ne', { x: 300, y: 50 }, base)
    expect(ne).toEqual({ x: 100, y: 50, width: 200, height: 100 })

    const sw = resizePlacement(origin, 'sw', { x: 50, y: 150 }, base)
    expect(sw).toEqual({ x: 50, y: 100, width: 150, height: 75 })
  })

  it('横向与纵向变化不一致时采用相对变化更大的一方', () => {
    const next = resizePlacement(origin, 'se', { x: 150, y: 300 }, base)
    expect(next).toEqual({ x: 100, y: 100, width: 400, height: 200 })
  })

  it('不小于最小边长', () => {
    const next = resizePlacement(origin, 'se', { x: 101, y: 101 }, { ...base, minSize: 12 })
    expect(next.width).toBeCloseTo(24, 6)
    expect(next.height).toBeCloseTo(12, 6)
    expect(next.x).toBe(100)
    expect(next.y).toBe(100)
  })

  it('缩放结果不超出页面边界且锚点保持不动', () => {
    const corner: SignaturePlacement = { x: 10, y: 10, width: 100, height: 50 }
    const next = resizePlacement(
      corner,
      'nw',
      { x: -500, y: -500 },
      { pageWidth: 595, pageHeight: 842 },
    )
    expect(next.x).toBeCloseTo(0, 6)
    expect(next.y).toBeCloseTo(5, 6)
    expect(next.width).toBeCloseTo(110, 6)
    expect(next.height).toBeCloseTo(55, 6)
    expect(next.x + next.width).toBeCloseTo(110, 6)
    expect(next.y + next.height).toBeCloseTo(60, 6)
    expect(next.x).toBeGreaterThanOrEqual(0)
    expect(next.y).toBeGreaterThanOrEqual(0)

    const bottomRight = resizePlacement(
      { x: 400, y: 700, width: 100, height: 50 },
      'se',
      { x: 5000, y: 5000 },
      { pageWidth: 595, pageHeight: 842 },
    )
    expect(bottomRight.x).toBeCloseTo(400, 6)
    expect(bottomRight.y).toBeCloseTo(700, 6)
    expect(bottomRight.width).toBeCloseTo(195, 6)
    expect(bottomRight.height).toBeCloseTo(97.5, 6)
    expect(bottomRight.x + bottomRight.width).toBeLessThanOrEqual(595)
    expect(bottomRight.y + bottomRight.height).toBeLessThanOrEqual(842)
  })

  it('指针越过锚点时收敛到最小尺寸，尺寸为零的原矩形保持不变', () => {
    const flipped = resizePlacement(origin, 'se', { x: 0, y: 0 }, base)
    expect(flipped.width).toBeCloseTo(24, 6)
    expect(flipped.height).toBeCloseTo(12, 6)
    const empty = { x: 1, y: 2, width: 0, height: 0 }
    expect(resizePlacement(empty, 'se', { x: 100, y: 100 }, base)).toEqual(empty)
  })
})

describe('localDateString', () => {
  it('按本地日期输出 YYYY-MM-DD 并补零', () => {
    expect(localDateString(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(localDateString(new Date(2026, 11, 26))).toBe('2026-12-26')
  })
})

describe('decodeDataUrl', () => {
  it('解码 base64 PNG data URL', () => {
    const { mime, bytes } = decodeDataUrl(PNG_1X1)
    expect(mime).toBe('image/png')
    expect(Array.from(bytes.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(bytes.length).toBeGreaterThan(8)
  })

  it('拒绝非 base64 或格式错误的 data URL', () => {
    expect(() => decodeDataUrl('not-a-data-url')).toThrow('INVALID_DATA_URL')
    expect(() => decodeDataUrl('data:image/png,raw')).toThrow('INVALID_DATA_URL')
  })
})

describe('parseSavedSignatures', () => {
  const valid = {
    id: 'a',
    dataUrl: PNG_1X1,
    width: 120,
    height: 40,
    createdAt: 1000,
  }

  it('解析有效记录并过滤无效条目与重复 id', () => {
    const raw = JSON.stringify([
      valid,
      { ...valid, id: 'a' },
      { ...valid, id: 'b', dataUrl: 'https://example.com/a.png' },
      { ...valid, id: 'c', width: -1 },
      { ...valid, id: 'd', height: '40' },
      { ...valid, id: 'e', createdAt: 'yesterday' },
      null,
      'text',
      { ...valid, id: 'f', width: 80, height: 30 },
    ])
    expect(parseSavedSignatures(raw)).toEqual([
      valid,
      { ...valid, id: 'e', createdAt: 0 },
      { ...valid, id: 'f', width: 80, height: 30 },
    ])
  })

  it('过滤缺少 base64 内容或内容非法的 PNG 记录', () => {
    const raw = JSON.stringify([
      { ...valid, id: 'empty', dataUrl: 'data:image/png;base64,' },
      { ...valid, id: 'broken', dataUrl: 'data:image/png;base64,@@@' },
      { ...valid, id: 'truncated', dataUrl: 'data:image/png;base64,iVBORw0KGgo' },
      { ...valid, id: 'ok' },
    ])
    expect(parseSavedSignatures(raw)).toEqual([{ ...valid, id: 'ok' }])
  })

  it('无效输入返回空数组', () => {
    expect(parseSavedSignatures(null)).toEqual([])
    expect(parseSavedSignatures('')).toEqual([])
    expect(parseSavedSignatures('{')).toEqual([])
    expect(parseSavedSignatures(JSON.stringify({ list: [valid] }))).toEqual([])
  })

  it('最多保留上限数量的签名', () => {
    const list = Array.from({ length: MAX_SAVED_SIGNATURES + 5 }, (_, index) => ({
      ...valid,
      id: `id-${index}`,
    }))
    const parsed = parseSavedSignatures(JSON.stringify(list))
    expect(parsed).toHaveLength(MAX_SAVED_SIGNATURES)
    expect(parsed[0].id).toBe('id-0')
  })

  it('只接受与 embedPng 一致的 PNG data URL', () => {
    const raw = JSON.stringify([
      valid,
      { ...valid, id: 'jpeg', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' },
      { ...valid, id: 'webp', dataUrl: 'data:image/webp;base64,UklGRg==' },
    ])
    expect(parseSavedSignatures(raw).map((item) => item.id)).toEqual(['a'])
  })
})

describe('applyPdfSignatures', () => {
  it('嵌入高清 PNG 并保持页数、旋转角与 PDF 有效性', async () => {
    const source = await PDFDocument.create()
    const first = source.addPage([400, 600])
    first.setRotation(degrees(90))
    source.addPage([400, 600])
    const inputBytes = await source.save()
    const input = new Blob([inputBytes], { type: 'application/pdf' })

    const output = await applyPdfSignatures(input, [
      { page: 0, dataUrl: PNG_1X1, x: 20, y: 30, width: 120, height: 40 },
      { page: 1, dataUrl: PNG_1X1, x: 50, y: 60, width: 80, height: 30 },
      { page: 9, dataUrl: PNG_1X1, x: 0, y: 0, width: 10, height: 10 },
    ])
    expect(output.type).toBe('application/pdf')

    const result = await PDFDocument.load(new Uint8Array(await output.arrayBuffer()))
    expect(result.getPageCount()).toBe(2)
    expect(result.getPage(0).getRotation().angle).toBe(90)
    expect(result.getPage(1).getRotation().angle).toBe(0)
    expect(output.size).toBeGreaterThan(input.size)
  })

  it('没有签名时拒绝导出', async () => {
    const source = await PDFDocument.create()
    source.addPage([200, 200])
    const input = new Blob([await source.save()], { type: 'application/pdf' })
    await expect(applyPdfSignatures(input, [])).rejects.toThrow('EMPTY_SIGNATURES')
  })

  it('拒绝非 PNG 的签名图，避免静默失败', async () => {
    const source = await PDFDocument.create()
    source.addPage([200, 200])
    const input = new Blob([await source.save()], { type: 'application/pdf' })
    await expect(
      applyPdfSignatures(input, [
        { page: 0, dataUrl: 'data:image/jpeg;base64,/9j/4AAQ', x: 0, y: 0, width: 10, height: 10 },
      ]),
    ).rejects.toThrow('UNSUPPORTED_SIGNATURE_FORMAT')
  })
})
