import { describe, expect, it } from 'vitest'
import {
  convertCase,
  countText,
  dedupeText,
  diffLinesSideBySide,
  diffUnified,
  type CaseStyle,
} from '@/utils/office/text'

describe('countText', () => {
  it('空文本返回全零统计', () => {
    expect(countText('')).toEqual({
      chars: 0,
      charsNoSpace: 0,
      cjk: 0,
      words: 0,
      numbers: 0,
      lines: 0,
      paragraphs: 0,
      sentences: 0,
      readingSeconds: 0,
    })
  })

  it('统计英文单词、数字与行数', () => {
    expect(countText('Hello world')).toEqual({
      chars: 11,
      charsNoSpace: 10,
      cjk: 0,
      words: 2,
      numbers: 0,
      lines: 1,
      paragraphs: 1,
      sentences: 1,
      readingSeconds: 1,
    })
  })

  it('统计中文、标点和段落', () => {
    expect(countText('你好，世界！这是测试。')).toMatchObject({
      chars: 11,
      cjk: 8,
      sentences: 2,
      paragraphs: 1,
    })
    expect(countText('第一段\n\n第二段\n123 456.78')).toMatchObject({
      chars: 19,
      charsNoSpace: 15,
      cjk: 6,
      numbers: 2,
      lines: 4,
      paragraphs: 2,
    })
    expect(countText('a\r\nb').lines).toBe(2)
  })

  it('阅读时间按中文字数与英文词数估算', () => {
    expect(countText('字'.repeat(300)).readingSeconds).toBe(60)
  })
})

describe('convertCase', () => {
  it('大小写、标题与句首大写', () => {
    expect(convertCase('Hello World', 'upper')).toBe('HELLO WORLD')
    expect(convertCase('Hello World', 'lower')).toBe('hello world')
    expect(convertCase('helloWorld', 'title')).toBe('Hello World')
    expect(convertCase('foo_bar-baz 42', 'title')).toBe('Foo Bar Baz 42')
    expect(convertCase('hello world. this is a test', 'sentence')).toBe('Hello world. This is a test')
    expect(convertCase('', 'upper')).toBe('')
  })

  it('驼峰、帕斯卡与连接符命名', () => {
    expect(convertCase('hello world', 'camel')).toBe('helloWorld')
    expect(convertCase('hello_world', 'pascal')).toBe('HelloWorld')
    expect(convertCase('HTTPServer', 'snake')).toBe('http_server')
    expect(convertCase('Hello World', 'kebab')).toBe('hello-world')
    expect(convertCase('hello world', 'constant')).toBe('HELLO_WORLD')
    expect(convertCase('ab-cd', 'alternating')).toBe('aB-cD')
  })

  it('无有效词时返回原文，未知样式原样返回', () => {
    expect(convertCase('---', 'title')).toBe('---')
    expect(convertCase('Hello', 'unknown' as CaseStyle)).toBe('Hello')
  })
})

describe('dedupeText', () => {
  it('忽略大小写与首尾空白并统计重复项', () => {
    expect(
      dedupeText('apple\nBanana\napple \nbanana\n\napple', {
        ignoreCase: true,
        trim: true,
        removeEmpty: true,
        sort: 'none',
      }),
    ).toEqual({
      lines: ['apple', 'Banana'],
      total: 5,
      removed: 3,
      duplicates: [
        { value: 'apple', count: 3 },
        { value: 'Banana', count: 2 },
      ],
    })
  })

  it('保留空行并按长度或字典序排序', () => {
    expect(
      dedupeText('bb\nb\naaa\na', {
        ignoreCase: false,
        trim: false,
        removeEmpty: false,
        sort: 'length',
      }),
    ).toEqual({
      lines: ['a', 'b', 'bb', 'aaa'],
      total: 4,
      removed: 0,
      duplicates: [],
    })
    expect(
      dedupeText('c\na\nb\na', {
        ignoreCase: false,
        trim: false,
        removeEmpty: true,
        sort: 'asc',
      }),
    ).toMatchObject({ lines: ['a', 'b', 'c'], total: 4, removed: 1 })
  })

  it('处理 CRLF 并按重复次数排序', () => {
    const result = dedupeText('x\r\nx\r\ny\r\ny\r\ny\r\nz', {
      ignoreCase: false,
      trim: false,
      removeEmpty: true,
      sort: 'none',
    })
    expect(result.lines).toEqual(['x', 'y', 'z'])
    expect(result.removed).toBe(3)
    expect(result.duplicates).toEqual([
      { value: 'y', count: 3 },
      { value: 'x', count: 2 },
    ])
  })
})

describe('diffLinesSideBySide', () => {
  it('相同文本返回全部 same 行', async () => {
    expect(await diffLinesSideBySide('a\nb\nc', 'a\nb\nc', {})).toEqual({
      rows: [
        { left: 'a', right: 'a', type: 'same' },
        { left: 'b', right: 'b', type: 'same' },
        { left: 'c', right: 'c', type: 'same' },
      ],
      added: 0,
      removed: 0,
    })
  })

  it('标记修改、删除与新增行', async () => {
    expect(await diffLinesSideBySide('a\nb\nc\n', 'a\nB\nc\n', {})).toEqual({
      rows: [
        { left: 'a', right: 'a', type: 'same' },
        { left: 'b', right: 'B', type: 'changed' },
        { left: 'c', right: 'c', type: 'same' },
      ],
      added: 1,
      removed: 1,
    })
    expect(await diffLinesSideBySide('a\nb\nc', 'a\nc', {})).toEqual({
      rows: [
        { left: 'a', right: 'a', type: 'same' },
        { left: 'b', right: null, type: 'changed' },
        { left: 'c', right: 'c', type: 'same' },
      ],
      added: 0,
      removed: 1,
    })
    expect(await diffLinesSideBySide('', 'x', {})).toEqual({
      rows: [{ left: null, right: 'x', type: 'changed' }],
      added: 1,
      removed: 0,
    })
    expect(await diffLinesSideBySide('x', '', {})).toEqual({
      rows: [{ left: 'x', right: null, type: 'changed' }],
      added: 0,
      removed: 1,
    })
  })

  it('忽略大小写时视为相同行', async () => {
    expect(await diffLinesSideBySide('Hello\nWorld', 'hello\nWorld', { ignoreCase: true })).toEqual({
      rows: [
        { left: 'Hello', right: 'hello', type: 'same' },
        { left: 'World', right: 'World', type: 'same' },
      ],
      added: 0,
      removed: 0,
    })
  })
})

describe('diffUnified', () => {
  it('按字符比较返回差异片段', async () => {
    const changes = await diffUnified('ABC', 'AXC', 'chars', {})
    expect(changes.map(({ value, added, removed }) => ({ value, added, removed }))).toEqual([
      { value: 'A', added: false, removed: false },
      { value: 'B', added: false, removed: true },
      { value: 'X', added: true, removed: false },
      { value: 'C', added: false, removed: false },
    ])
  })

  it('按词比较并支持忽略大小写', async () => {
    const words = await diffUnified('hello world', 'hello brave world', 'words', {})
    expect(words.map(({ value, added, removed }) => ({ value, added, removed }))).toEqual([
      { value: 'hello ', added: false, removed: false },
      { value: 'brave ', added: true, removed: false },
      { value: 'world', added: false, removed: false },
    ])
    const caseOnly = await diffUnified('ABC', 'abc', 'chars', { ignoreCase: true })
    expect(caseOnly.every((change) => !change.added && !change.removed)).toBe(true)
  })
})
