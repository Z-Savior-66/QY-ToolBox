/** 文本统计、命名转换、去重与对比 */
import type { ChangeObject } from 'diff'

export interface TextStats {
  chars: number
  charsNoSpace: number
  cjk: number
  words: number
  numbers: number
  lines: number
  paragraphs: number
  sentences: number
  readingSeconds: number
}

export function countText(text: string): TextStats {
  if (!text) {
    return {
      chars: 0,
      charsNoSpace: 0,
      cjk: 0,
      words: 0,
      numbers: 0,
      lines: 0,
      paragraphs: 0,
      sentences: 0,
      readingSeconds: 0,
    }
  }
  const chars = Array.from(text).length
  const charsNoSpace = Array.from(text.replace(/\s/g, '')).length
  const cjk = text.match(/[㐀-䶿一-鿿豈-﫿]/g)?.length ?? 0
  const words = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)?.length ?? 0
  const numbers = text.match(/\d+(?:[.,]\d+)*/g)?.length ?? 0
  const lines = text.split(/\r\n|\r|\n/).length
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean).length
  const sentences =
    text
      .split(/[.!?。！？…]+/)
      .map((part) => part.trim())
      .filter(Boolean).length || 1
  const readingSeconds = Math.max(1, Math.round((cjk / 300) * 60 + (words / 200) * 60))
  return { chars, charsNoSpace, cjk, words, numbers, lines, paragraphs, sentences, readingSeconds }
}

function splitWords(text: string): string[] {
  return text
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

function capitalize(word: string): string {
  if (!word) return word
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export type CaseStyle =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'kebab'
  | 'constant'
  | 'alternating'

export function convertCase(text: string, style: CaseStyle): string {
  if (!text) return ''
  switch (style) {
    case 'upper':
      return text.toUpperCase()
    case 'lower':
      return text.toLowerCase()
    case 'title': {
      const words = splitWords(text)
      if (!words.length) return text
      return words.map(capitalize).join(' ')
    }
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^|[.!?。！？]\s*)([a-zà-ÿ])/g, (_, prefix: string, char: string) => {
          return prefix + char.toUpperCase()
        })
    case 'camel': {
      const words = splitWords(text)
      if (!words.length) return text
      return (
        words[0].toLowerCase() +
        words
          .slice(1)
          .map(capitalize)
          .join('')
      )
    }
    case 'pascal':
      return splitWords(text).map(capitalize).join('')
    case 'snake':
      return splitWords(text)
        .map((word) => word.toLowerCase())
        .join('_')
    case 'kebab':
      return splitWords(text)
        .map((word) => word.toLowerCase())
        .join('-')
    case 'constant':
      return splitWords(text)
        .map((word) => word.toUpperCase())
        .join('_')
    case 'alternating': {
      let letterIndex = 0
      return Array.from(text)
        .map((char) => {
          if (!/[a-zA-Z]/.test(char)) return char
          const result = letterIndex % 2 === 0 ? char.toLowerCase() : char.toUpperCase()
          letterIndex += 1
          return result
        })
        .join('')
    }
    default:
      return text
  }
}

export interface DedupeOptions {
  ignoreCase: boolean
  trim: boolean
  removeEmpty: boolean
  sort: 'none' | 'asc' | 'length'
}

export interface DedupeResult {
  lines: string[]
  total: number
  removed: number
  duplicates: { value: string; count: number }[]
}

export function dedupeText(text: string, options: DedupeOptions): DedupeResult {
  const rawLines = text.split(/\r\n|\r|\n/)
  const seen = new Map<string, { value: string; count: number }>()
  const unique: string[] = []
  let total = 0

  for (const raw of rawLines) {
    const line = options.trim ? raw.trim() : raw
    if (options.removeEmpty && !line) continue
    total += 1
    const key = options.ignoreCase ? line.toLowerCase() : line
    const existing = seen.get(key)
    if (existing) {
      existing.count += 1
      continue
    }
    seen.set(key, { value: line, count: 1 })
    unique.push(line)
  }

  if (options.sort === 'asc') {
    unique.sort((a, b) => a.localeCompare(b))
  } else if (options.sort === 'length') {
    unique.sort((a, b) => a.length - b.length || a.localeCompare(b))
  }

  const duplicates = Array.from(seen.values())
    .filter((item) => item.count > 1)
    .sort((a, b) => b.count - a.count)

  return { lines: unique, total, removed: total - unique.length, duplicates }
}

export interface DiffRow {
  left: string | null
  right: string | null
  type: 'same' | 'changed'
}

export interface LineDiffResult {
  rows: DiffRow[]
  added: number
  removed: number
}

function splitChunkLines(value: string): string[] {
  const normalized = value.replace(/\r\n?/g, '\n')
  if (!normalized) return []
  const lines = normalized.split('\n')
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

export async function diffLinesSideBySide(
  oldText: string,
  newText: string,
  options: { ignoreCase?: boolean; ignoreWhitespace?: boolean },
): Promise<LineDiffResult> {
  const { diffLines } = await import('diff')
  const normalize = (text: string) => (options.ignoreCase ? text.toLowerCase() : text)
  const changes = diffLines(normalize(oldText), normalize(newText), {
    ignoreWhitespace: options.ignoreWhitespace,
    newlineIsToken: false,
    stripTrailingCr: true,
  })

  // diffLines 不支持 ignoreCase，对归一化后的文本做差异，再按行数映射回原文
  const oldLines = splitChunkLines(oldText)
  const newLines = splitChunkLines(newText)
  let oldIndex = 0
  let newIndex = 0

  const rows: DiffRow[] = []
  let added = 0
  let removed = 0
  let pendingRemoved: string[] = []
  let pendingAdded: string[] = []

  const flush = () => {
    const max = Math.max(pendingRemoved.length, pendingAdded.length)
    for (let i = 0; i < max; i += 1) {
      rows.push({
        left: pendingRemoved[i] ?? null,
        right: pendingAdded[i] ?? null,
        type: 'changed',
      })
    }
    pendingRemoved = []
    pendingAdded = []
  }

  for (const change of changes) {
    const count = splitChunkLines(change.value).length
    if (change.added) {
      const lines = newLines.slice(newIndex, newIndex + count)
      newIndex += count
      pendingAdded.push(...lines)
      added += lines.length
      continue
    }
    if (change.removed) {
      const lines = oldLines.slice(oldIndex, oldIndex + count)
      oldIndex += count
      pendingRemoved.push(...lines)
      removed += lines.length
      continue
    }
    flush()
    const leftChunk = oldLines.slice(oldIndex, oldIndex + count)
    const rightChunk = newLines.slice(newIndex, newIndex + count)
    oldIndex += count
    newIndex += count
    for (let i = 0; i < Math.max(leftChunk.length, rightChunk.length); i += 1) {
      const left = leftChunk[i] ?? rightChunk[i] ?? ''
      const right = rightChunk[i] ?? leftChunk[i] ?? ''
      rows.push({ left, right, type: 'same' })
    }
  }
  flush()
  return { rows, added, removed }
}

export async function diffUnified(
  oldText: string,
  newText: string,
  mode: 'words' | 'chars',
  options: { ignoreCase?: boolean; ignoreWhitespace?: boolean },
): Promise<ChangeObject<string>[]> {
  const diff = await import('diff')
  return mode === 'words'
    ? diff.diffWordsWithSpace(oldText, newText, {
        ignoreCase: options.ignoreCase,
      })
    : diff.diffChars(oldText, newText, {
        ignoreCase: options.ignoreCase,
      })
}
