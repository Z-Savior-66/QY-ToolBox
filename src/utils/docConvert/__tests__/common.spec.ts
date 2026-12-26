import { describe, expect, it } from 'vitest'
import {
  buildBatchOutput,
  dedupeConvertOutputs,
  mergeConvertParts,
  type ConvertOutput,
} from '@/utils/docConvert/common'

function imageBlob(label: string) {
  return new Blob([label], { type: 'image/png' })
}

describe('dedupeConvertOutputs', () => {
  it('重名时跳过已占用的序号，避免再次冲突', () => {
    const outputs: ConvertOutput[] = [
      { blob: imageBlob('1'), fileName: 'page.png' },
      { blob: imageBlob('2'), fileName: 'page (2).png' },
      { blob: imageBlob('3'), fileName: 'page.png' },
    ]
    expect(dedupeConvertOutputs(outputs).map((part) => part.name)).toEqual([
      'page.png',
      'page (2).png',
      'page (3).png',
    ])
  })
})

describe('buildBatchOutput', () => {
  it('等待 ZIP 生成后再返回可下载的批量结果', async () => {
    const outputs: ConvertOutput[] = [
      { blob: imageBlob('1'), fileName: 'a.png' },
      { blob: imageBlob('2'), fileName: 'b.png' },
    ]
    const result = await buildBatchOutput(outputs, '批量.zip')
    expect(result.blob).toBeInstanceOf(Blob)
    expect(result.fileName).toBe('批量.zip')
    expect(result.parts).toBeUndefined()
  })

  it('keepParts 时保留多 PDF 的图片分片', async () => {
    const outputs: ConvertOutput[] = [
      {
        blob: imageBlob('zip'),
        fileName: 'A.zip',
        parts: [{ name: 'A-第1页.png', blob: imageBlob('a1') }],
      },
      {
        blob: imageBlob('zip'),
        fileName: 'B.zip',
        parts: [{ name: 'B-第1页.png', blob: imageBlob('b1') }],
      },
    ]
    const result = await buildBatchOutput(outputs, '批量.zip', true)
    expect(result.blob).toBeInstanceOf(Blob)
    expect(result.parts?.map((part) => part.name)).toEqual(['A-第1页.png', 'B-第1页.png'])
  })
})

describe('mergeConvertParts', () => {
  it('汇总多个 PDF 的图片分片并保持顺序', () => {
    const outputs: ConvertOutput[] = [
      {
        blob: new Blob(['z1'], { type: 'application/zip' }),
        fileName: 'A-批量转换.zip',
        parts: [
          { name: 'A-第1页.png', blob: imageBlob('a1') },
          { name: 'A-第2页.png', blob: imageBlob('a2') },
        ],
      },
      {
        blob: new Blob(['z2'], { type: 'application/zip' }),
        fileName: 'B-批量转换.zip',
        parts: [{ name: 'B-第1页.png', blob: imageBlob('b1') }],
      },
    ]
    const parts = mergeConvertParts(outputs)
    expect(parts.map((part) => part.name)).toEqual([
      'A-第1页.png',
      'A-第2页.png',
      'B-第1页.png',
    ])
    expect(parts).toHaveLength(3)
  })

  it('分片重名时追加序号并保留扩展名', () => {
    const outputs: ConvertOutput[] = [
      {
        blob: imageBlob('x'),
        fileName: 'A.zip',
        parts: [{ name: 'page.png', blob: imageBlob('1') }],
      },
      {
        blob: imageBlob('y'),
        fileName: 'B.zip',
        parts: [
          { name: 'page.png', blob: imageBlob('2') },
          { name: 'page.png', blob: imageBlob('3') },
        ],
      },
    ]
    expect(mergeConvertParts(outputs).map((part) => part.name)).toEqual([
      'page.png',
      'page (2).png',
      'page (3).png',
    ])
  })

  it('忽略没有分片的结果', () => {
    expect(
      mergeConvertParts([{ blob: imageBlob('x'), fileName: 'out.txt' }]),
    ).toEqual([])
  })
})
