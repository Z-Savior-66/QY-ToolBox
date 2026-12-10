/** 字幕解析与烧录：支持 SRT / WebVTT，画面叠加由 Canvas 绘制后重新编码 */
import { processVideoFrames, type VideoOutputFormat, type VideoQuality } from './video'

export interface SubtitleCue {
  start: number
  end: number
  text: string
}

export type SubtitlePosition = 'top' | 'middle' | 'bottom'

export interface SubtitleStyle {
  /** 字号占画面高度的百分比 */
  fontSize: number
  color: string
  outline: boolean
  outlineColor: string
  /** 0–100，0 表示不绘制背景 */
  backgroundOpacity: number
  position: SubtitlePosition
}

export interface SubtitleBurnOptions {
  format: Extract<VideoOutputFormat, 'mp4' | 'webm'>
  quality: VideoQuality
  keepAudio: boolean
}

export class SubtitleParseError extends Error {
  constructor() {
    super('字幕文件无法解析')
    this.name = 'SubtitleParseError'
  }
}

const TIMESTAMP = /(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/

function parseTimestamp(value: string): number {
  const match = TIMESTAMP.exec(value.trim())
  if (!match) return Number.NaN
  const hours = Number(match[1] ?? 0)
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const fraction = Number(match[4].padEnd(3, '0').slice(0, 3))
  return hours * 3600 + minutes * 60 + seconds + fraction / 1000
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
}

function cleanCueText(lines: string[]): string {
  return decodeEntities(
    lines
      .join('\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .trim(),
  )
}

/** 读取字幕字节，优先按 UTF-8 严格解码，失败后回退 GBK（兼容常见旧字幕） */
export function decodeSubtitleText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('gbk', { fatal: true }).decode(bytes)
    } catch {
      throw new SubtitleParseError()
    }
  }
}

/** 解析 SRT / VTT 文本，按开始时间排序 */
export function parseSubtitles(content: string): SubtitleCue[] {
  const normalized = content.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const cues: SubtitleCue[] = []

  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].includes('-->')) continue
    const [startPart, endPart] = lines[index].split('-->')
    const start = parseTimestamp(startPart)
    const end = parseTimestamp((endPart ?? '').trim().split(/\s+/)[0] ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue

    const textLines: string[] = []
    let cursor = index + 1
    while (cursor < lines.length && lines[cursor].trim() !== '') {
      if (lines[cursor].includes('-->')) break
      textLines.push(lines[cursor])
      cursor += 1
    }
    const text = cleanCueText(textLines)
    if (text) cues.push({ start, end, text })
    index = cursor - 1
  }

  if (!cues.length) throw new SubtitleParseError()
  cues.sort((a, b) => a.start - b.start)
  return cues
}

/** 返回给定时刻的字幕，重叠时取开始时间较晚的一条 */
export function cueAt(cues: SubtitleCue[], time: number): SubtitleCue | null {
  let low = 0
  let high = cues.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (cues[middle].start <= time) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  if (found < 0) return null
  const cue = cues[found]
  return time < cue.end ? cue : null
}

const FONT_FAMILY = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'

interface SegmenterConstructor {
  new (
    locales?: string,
    options?: { granularity: 'word' },
  ): { segment(input: string): Iterable<{ segment: string }> }
}

function splitWords(paragraph: string): string[] {
  // Intl.Segmenter 可正确切分中英文与标点，旧浏览器回退为逐字符换行
  const Constructor = (
    globalThis.Intl as unknown as { Segmenter?: SegmenterConstructor }
  ).Segmenter
  if (!Constructor) return Array.from(paragraph)
  try {
    return Array.from(
      new Constructor(undefined, { granularity: 'word' }).segment(paragraph),
      (part) => part.segment,
    )
  } catch {
    return Array.from(paragraph)
  }
}

function wrapParagraph(
  ctx: CanvasRenderingContext2D,
  paragraph: string,
  maxWidth: number,
): string[] {
  const lines: string[] = []
  let line = ''
  const words = splitWords(paragraph)

  const pushLongToken = (token: string) => {
    for (const char of token) {
      if (line && ctx.measureText(line + char).width > maxWidth) {
        lines.push(line.trimEnd())
        line = char
      } else {
        line += char
      }
    }
  }

  for (const word of words) {
    if (ctx.measureText(line + word).width <= maxWidth || !line.trim()) {
      if (ctx.measureText(line + word).width > maxWidth && !line) pushLongToken(word)
      else line += word
      continue
    }
    lines.push(line.trimEnd())
    line = word.trimStart()
    if (line && ctx.measureText(line).width > maxWidth) {
      const carry = line
      line = ''
      pushLongToken(carry)
    }
  }
  if (line.trim()) lines.push(line.trimEnd())
  return lines.length ? lines : ['']
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  return text
    .split('\n')
    .flatMap((paragraph) => (paragraph.trim() ? wrapParagraph(ctx, paragraph.trim(), maxWidth) : ['']))
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

/** 在画布上绘制一条字幕，供导出与实时预览共用 */
export function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  style: SubtitleStyle,
) {
  const fontSize = Math.max(12, Math.round((height * style.fontSize) / 100))
  const lineHeight = fontSize * 1.32
  const maxWidth = width * 0.9
  ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const lines = wrapText(ctx, text, maxWidth)
  const blockHeight = lines.length * lineHeight
  const margin = height * 0.08
  let firstLineY: number
  if (style.position === 'top') firstLineY = margin + lineHeight / 2
  else if (style.position === 'middle') {
    firstLineY = (height - blockHeight) / 2 + lineHeight / 2
  } else firstLineY = height - margin - blockHeight + lineHeight / 2

  if (style.backgroundOpacity > 0) {
    let widest = 0
    for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width)
    const paddingX = fontSize * 0.45
    const paddingY = fontSize * 0.22
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, style.backgroundOpacity / 100)})`
    roundedRect(
      ctx,
      width / 2 - widest / 2 - paddingX,
      firstLineY - lineHeight / 2 - paddingY,
      widest + paddingX * 2,
      blockHeight + paddingY * 2,
      fontSize * 0.18,
    )
    ctx.fill()
  }

  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(2, fontSize * 0.14)
  ctx.strokeStyle = style.outlineColor
  ctx.fillStyle = style.color
  lines.forEach((line, index) => {
    const y = firstLineY + index * lineHeight
    if (style.outline) ctx.strokeText(line, width / 2, y)
    ctx.fillText(line, width / 2, y)
  })
}

/** 逐帧叠加字幕并重新编码视频，原声可保留 */
export async function burnSubtitles(
  file: Blob,
  cues: SubtitleCue[],
  style: SubtitleStyle,
  options: SubtitleBurnOptions,
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean,
): Promise<Blob> {
  if (!cues.length) throw new SubtitleParseError()
  return processVideoFrames(
    file,
    {
      format: options.format,
      codec: options.format === 'webm' ? 'vp9' : 'avc',
      quality: options.quality,
      keepAudio: options.keepAudio,
      audioBitrate: 192,
    },
    (ctx, width, height, time) => {
      const cue = cueAt(cues, time)
      if (cue) drawSubtitle(ctx, cue.text, width, height, style)
    },
    onProgress,
    shouldCancel,
  )
}
