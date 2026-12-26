import { describe, expect, it } from 'vitest'
import {
  escapeHtml,
  formatDuration,
  getBaseName,
  getExtension,
  isImageFile,
  readFileBuffer,
  readFileText,
  sanitizeArchivePath,
  sortedCopy,
} from '@/utils/office/common'

describe('escapeHtml', () => {
  it('转义 HTML 特殊字符', () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;',
    )
    expect(escapeHtml('普通文本')).toBe('普通文本')
  })
})

describe('文件名辅助', () => {
  it('getBaseName 去掉扩展名并保留多点名称', () => {
    expect(getBaseName('photo.jpg')).toBe('photo')
    expect(getBaseName('archive.tar.gz')).toBe('archive.tar')
    expect(getBaseName('noext')).toBe('noext')
    expect(getBaseName('path/to/file.png')).toBe('path/to/file')
    expect(getBaseName('.hidden')).toBe('file')
  })

  it('getExtension 返回小写扩展名', () => {
    expect(getExtension('photo.JPG')).toBe('jpg')
    expect(getExtension('archive.tar.gz')).toBe('gz')
    expect(getExtension('noext')).toBe('')
    expect(getExtension('path/file.WebP')).toBe('webp')
  })
})

describe('formatDuration', () => {
  it('秒级保留一位小数、分钟级四舍五入', () => {
    expect(formatDuration(0)).toBe('0.0s')
    expect(formatDuration(5.5)).toBe('5.5s')
    expect(formatDuration(9.94)).toBe('9.9s')
    expect(formatDuration(10)).toBe('10s')
    expect(formatDuration(45)).toBe('45s')
    expect(formatDuration(60)).toBe('1m 0s')
    expect(formatDuration(125)).toBe('2m 5s')
    expect(formatDuration(3599)).toBe('59m 59s')
  })
})

describe('sanitizeArchivePath', () => {
  it('统一路径分隔符并去掉前导斜杠', () => {
    expect(sanitizeArchivePath('a\\b\\c.txt')).toBe('a/b/c.txt')
    expect(sanitizeArchivePath('/etc/passwd')).toBe('etc/passwd')
  })

  it('替换向上跳转与非法字符', () => {
    expect(sanitizeArchivePath('../secret.txt')).toBe('_/secret.txt')
    expect(sanitizeArchivePath('a/../b')).toBe('a/_/b')
    expect(sanitizeArchivePath('..')).toBe('_')
    expect(sanitizeArchivePath('a:b?.txt')).toBe('a_b_.txt')
    expect(sanitizeArchivePath('a\u0000b')).toBe('a_b')
  })
})

describe('isImageFile', () => {
  it('根据 MIME 类型或扩展名判断图片', () => {
    expect(isImageFile({ type: 'image/png', name: 'a' } as File)).toBe(true)
    expect(isImageFile({ type: 'application/pdf', name: 'photo.JPG' } as File)).toBe(true)
    expect(isImageFile({ type: '', name: 'doc.pdf' } as File)).toBe(false)
  })
})

describe('sortedCopy', () => {
  it('返回排序后的新数组且不修改原数组', () => {
    const source = [3, 1, 2]
    expect(sortedCopy(source)).toEqual([1, 2, 3])
    expect(source).toEqual([3, 1, 2])
    expect(sortedCopy(source, (a, b) => b - a)).toEqual([3, 2, 1])
  })
})

describe('文件读取辅助', () => {
  it('readFileText 与 readFileBuffer 读取 Blob 内容', async () => {
    const blob = new Blob(['hello'])
    expect(await readFileText(blob)).toBe('hello')
    expect((await readFileBuffer(blob)).byteLength).toBe(5)
  })
})
