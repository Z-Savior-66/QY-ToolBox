/** 字幕时间轴编辑：SRT / WebVTT / ASS 解析、时间与文本调整及导出 */

import { decodeHTML } from 'entities'

export type SubtitleFormat = 'srt' | 'vtt' | 'ass'

export interface EditableSubtitleCue {
  id: string
  /** 开始时间（毫秒） */
  start: number
  /** 结束时间（毫秒） */
  end: number
  text: string
}

export interface ParsedSubtitleEditor {
  format: SubtitleFormat
  cues: EditableSubtitleCue[]
}

export interface SubtitleReplaceOptions {
  matchCase?: boolean
  useRegex?: boolean
}

export interface SubtitleReplaceResult {
  cues: EditableSubtitleCue[]
  count: number
}

export class SubtitleEditorParseError extends Error {
  constructor() {
    super('字幕无法解析')
    this.name = 'SubtitleEditorParseError'
  }
}

let cueSequence = 0

function nextCueId(): string {
  cueSequence += 1
  return `cue-${cueSequence}`
}

const TIMESTAMP = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/
const PLAIN_SECONDS = /^\d+(?:\.\d+)?$/

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0')
}

function normalizeDocument(content: string): string {
  return content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
}

/** 解析时间文本为毫秒；支持 HH:MM:SS.mmm、MM:SS.mmm 与纯秒数，无法识别时返回 NaN */
export function parseSubtitleTime(value: string): number {
  const input = value.trim()
  if (!input) return Number.NaN
  if (PLAIN_SECONDS.test(input)) return Math.round(Number(input) * 1000)
  const match = TIMESTAMP.exec(input)
  if (!match) return Number.NaN
  const hours = Number(match[1] ?? 0)
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  if (minutes >= 60 || seconds >= 60) return Number.NaN
  const fraction = Number((match[4] ?? '').padEnd(3, '0'))
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + fraction
}

/** 毫秒换算为 ASS 厘秒，非有限值按 0 处理 */
function toCentiseconds(ms: number): number {
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 10)) : 0
}

/** 以厘秒为单位格式化 ASS 时间码 */
function formatAssTime(centiseconds: number): string {
  const totalSeconds = Math.floor(centiseconds / 100)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(centiseconds % 100, 2)}`
}

/** 将毫秒格式化为对应字幕格式的时间码；ASS 四舍五入到厘秒 */
export function formatSubtitleTime(ms: number, format: SubtitleFormat): string {
  const safe = Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : 0
  if (format === 'ass') return formatAssTime(toCentiseconds(safe))
  const totalSeconds = Math.floor(safe / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const millis = safe % 1000
  const separator = format === 'srt' ? ',' : '.'
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}${separator}${pad(millis, 3)}`
}

/** 根据内容特征判断字幕格式，默认按 SRT 处理 */
export function detectSubtitleFormat(content: string): SubtitleFormat {
  const text = content.replace(/^\uFEFF/, '').trimStart()
  if (/^WEBVTT(?:\s|$)/i.test(text)) return 'vtt'
  if (/^\[(?:script info|events|v4\+? styles)\]/im.test(text) || /^dialogue\s*:/im.test(text)) {
    return 'ass'
  }
  return 'srt'
}

interface Timing {
  start: number
  end: number
}

function parseTimingLine(line: string): Timing | null {
  const arrowIndex = line.indexOf('-->')
  if (arrowIndex === -1) return null
  const startRaw = line.slice(0, arrowIndex).trim()
  const endRaw = line.slice(arrowIndex + 3).trim().split(/\s+/)[0] ?? ''
  const start = parseSubtitleTime(startRaw)
  const end = parseSubtitleTime(endRaw)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  return { start, end }
}

function parseSrtCues(content: string): EditableSubtitleCue[] {
  const lines = normalizeDocument(content).split('\n')
  const cues: EditableSubtitleCue[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.includes('-->')) {
      index += 1
      continue
    }
    const timing = parseTimingLine(line)
    if (!timing) {
      index += 1
      continue
    }
    const textLines: string[] = []
    let cursor = index + 1
    while (cursor < lines.length && lines[cursor].trim() !== '') {
      if (lines[cursor].includes('-->')) break
      // 缺少空行分隔时，下一段的序号与时间轴行紧随正文之后
      if (/^\d+$/.test(lines[cursor].trim()) && lines[cursor + 1]?.includes('-->')) break
      textLines.push(lines[cursor])
      cursor += 1
    }
    cues.push({
      id: nextCueId(),
      start: timing.start,
      end: timing.end,
      text: textLines.join('\n').trim(),
    })
    index = cursor
  }
  return cues
}

function parseVttCues(content: string): EditableSubtitleCue[] {
  const lines = normalizeDocument(content).split('\n')
  const cues: EditableSubtitleCue[] = []
  let index = 0
  while (index < lines.length && lines[index].trim() === '') index += 1
  if (index < lines.length && /^WEBVTT(?:\s|$)/i.test(lines[index].trim())) {
    while (index < lines.length && lines[index].trim() !== '') index += 1
  }
  while (index < lines.length) {
    while (index < lines.length && lines[index].trim() === '') index += 1
    if (index >= lines.length) break
    const blockStart = index
    while (index < lines.length && lines[index].trim() !== '') index += 1
    const block = lines.slice(blockStart, index)
    if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/i.test(block[0].trim())) continue
    const timingIndex = block.findIndex((line) => line.includes('-->'))
    if (timingIndex === -1) continue
    const timing = parseTimingLine(block[timingIndex])
    if (!timing) continue
    cues.push({
      id: nextCueId(),
      start: timing.start,
      end: timing.end,
      text: block
        .slice(timingIndex + 1)
        .join('\n')
        .trim(),
    })
  }
  return cues
}

const DEFAULT_ASS_FIELDS = [
  'layer',
  'start',
  'end',
  'style',
  'name',
  'marginl',
  'marginr',
  'marginv',
  'effect',
  'text',
]

function decodeAssText(text: string): string {
  return text
    .split(/(\{[^}]*\})/g)
    .map((part) =>
      part.startsWith('{')
        ? part
        : part.replace(/\\N/g, '\n').replace(/\\n/g, '\n').replace(/\\h/g, ' '),
    )
    .join('')
}

function splitAssValues(payload: string, fieldCount: number): string[] {
  if (fieldCount <= 1) return [payload]
  const parts = payload.split(',')
  if (parts.length <= fieldCount) return parts
  return [...parts.slice(0, fieldCount - 1), parts.slice(fieldCount - 1).join(',')]
}

function parseAssCues(content: string): EditableSubtitleCue[] {
  const lines = normalizeDocument(content).split('\n')
  const cues: EditableSubtitleCue[] = []
  // 无节头的纯 Dialogue 片段（section 为 null）与 [Events] 节内的事件都按默认字段解析
  let section: string | null = null
  let fields = DEFAULT_ASS_FIELDS
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim().toLowerCase()
      continue
    }
    if (section !== null && section !== 'events') continue
    const colonIndex = line.indexOf(':')
    if (colonIndex === -1) continue
    const keyword = line.slice(0, colonIndex).trim().toLowerCase()
    const payload = line.slice(colonIndex + 1).replace(/^\s+/, '')
    if (keyword === 'format') {
      const parsedFields = payload.split(',').map((item) => item.trim().toLowerCase())
      if (parsedFields.length) fields = parsedFields
      continue
    }
    if (keyword !== 'dialogue') continue
    const values = splitAssValues(payload, fields.length)
    const startIndex = fields.indexOf('start')
    const endIndex = fields.indexOf('end')
    const textIndex = fields.indexOf('text')
    if (startIndex === -1 || endIndex === -1 || textIndex === -1) continue
    const start = parseSubtitleTime(values[startIndex] ?? '')
    const end = parseSubtitleTime(values[endIndex] ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    cues.push({
      id: nextCueId(),
      start,
      end,
      text: decodeAssText(values[textIndex] ?? '').trim(),
    })
  }
  return cues
}

function parseWithFormat(content: string, format: SubtitleFormat): EditableSubtitleCue[] {
  if (format === 'vtt') return parseVttCues(content)
  if (format === 'ass') return parseAssCues(content)
  return parseSrtCues(content)
}

/** 按开始时间稳定排序，返回新数组 */
export function sortCuesByTime<T extends { start: number; end: number }>(
  cues: readonly T[],
): T[] {
  return cues
    .map((cue, index) => ({ cue, index }))
    .sort((a, b) => a.cue.start - b.cue.start || a.index - b.index)
    .map((item) => item.cue)
}

/** 解析 SRT / VTT / ASS 字幕；不指定格式时自动识别，扩展名与内容不符时自动回退 */
export function parseSubtitleEditor(
  content: string,
  format?: SubtitleFormat,
): ParsedSubtitleEditor {
  const normalized = normalizeDocument(content)
  if (!normalized.trim()) throw new SubtitleEditorParseError()
  const guessed = detectSubtitleFormat(normalized)
  let resolved: SubtitleFormat = format ?? guessed
  let cues = parseWithFormat(normalized, resolved)
  if (!cues.length && resolved !== guessed) {
    resolved = guessed
    cues = parseWithFormat(normalized, guessed)
  }
  if (!cues.length) throw new SubtitleEditorParseError()
  return { format: resolved, cues: sortCuesByTime(cues) }
}

function normalizeCueText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .join('\n')
    .trim()
}

function serializeSrt(cues: readonly EditableSubtitleCue[]): string {
  const blocks = cues.map((cue, index) => {
    const text = normalizeCueText(cue.text)
    const timing = `${formatSubtitleTime(cue.start, 'srt')} --> ${formatSubtitleTime(cue.end, 'srt')}`
    return `${index + 1}\n${timing}${text ? `\n${text}` : ''}`
  })
  return blocks.length ? `${blocks.join('\n\n')}\n` : ''
}

function serializeVtt(cues: readonly EditableSubtitleCue[]): string {
  const blocks = cues.map((cue, index) => {
    const text = normalizeCueText(cue.text)
    const timing = `${formatSubtitleTime(cue.start, 'vtt')} --> ${formatSubtitleTime(cue.end, 'vtt')}`
    return `${index + 1}\n${timing}${text ? `\n${text}` : ''}`
  })
  return blocks.length ? `WEBVTT\n\n${blocks.join('\n\n')}\n` : 'WEBVTT\n'
}

const ASS_HEADER = [
  '[Script Info]',
  'ScriptType: v4.00+',
  'PlayResX: 1920',
  'PlayResY: 1080',
  'WrapStyle: 0',
  'ScaledBorderAndShadow: yes',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Default,Microsoft YaHei,64,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,3,1,2,40,40,40,1',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
].join('\n')

function serializeAss(cues: readonly EditableSubtitleCue[]): string {
  const events = cues.map((cue) => {
    const text = normalizeCueText(cue.text).replace(/\n/g, '\\N')
    const startCentiseconds = toCentiseconds(cue.start)
    // 厘秒精度会吞掉极短字幕，导出时至少保留 1 厘秒，避免重新导入后被丢弃
    const endCentiseconds = Math.max(startCentiseconds + 1, toCentiseconds(cue.end))
    const start = formatAssTime(startCentiseconds)
    const end = formatAssTime(endCentiseconds)
    return `Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`
  })
  return events.length ? `${ASS_HEADER}\n${events.join('\n')}\n` : `${ASS_HEADER}\n`
}

/** 序列化为 SRT / VTT / ASS 文本，导出前按开始时间排序 */
export function serializeSubtitles(
  cues: readonly EditableSubtitleCue[],
  format: SubtitleFormat,
): string {
  const sorted = sortCuesByTime(cues)
  if (format === 'vtt') return serializeVtt(sorted)
  if (format === 'ass') return serializeAss(sorted)
  return serializeSrt(sorted)
}

/** 新建一条字幕，默认时长 2 秒 */
export function createCue(start: number, duration = 2000, text = ''): EditableSubtitleCue {
  const safeStart = Number.isFinite(start) ? Math.max(0, Math.round(start)) : 0
  const safeDuration = Number.isFinite(duration) ? Math.max(1, Math.round(duration)) : 2000
  return { id: nextCueId(), start: safeStart, end: safeStart + safeDuration, text }
}

/** 整体平移时间轴；起点被截到 0 毫秒的条目保持原时长 */
export function shiftSubtitles(
  cues: readonly EditableSubtitleCue[],
  offsetMs: number,
): EditableSubtitleCue[] {
  const offset = Number.isFinite(offsetMs) ? Math.round(offsetMs) : 0
  return cues.map((cue) => {
    const duration = Math.max(0, cue.end - cue.start)
    const start = Math.max(0, cue.start + offset)
    return { ...cue, start, end: start + duration }
  })
}

/** 按播放倍速缩放时间轴：2× 表示时长减半，非法倍率保持原样 */
export function scaleSubtitleSpeed(
  cues: readonly EditableSubtitleCue[],
  speed: number,
): EditableSubtitleCue[] {
  const factor = Number.isFinite(speed) && speed > 0 ? speed : 1
  return cues.map((cue) => {
    const start = Math.max(0, Math.round(cue.start / factor))
    // 高倍速下取整可能让起止重合，至少保留 1 毫秒时长
    const end = Math.max(start + 1, Math.round(cue.end / factor))
    return { ...cue, start, end }
  })
}

function splitCueText(text: string, ratio: number): [string, string] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (lines.length > 1) {
    const cut = Math.min(lines.length - 1, Math.max(1, Math.round(lines.length * ratio)))
    return [lines.slice(0, cut).join('\n').trim(), lines.slice(cut).join('\n').trim()]
  }
  const chars = Array.from(lines[0] ?? '')
  if (!chars.length) return ['', '']
  if (chars.length === 1) return [chars[0], '']
  let cut = Math.min(chars.length - 1, Math.max(1, Math.round(chars.length * ratio)))
  // 英文尽量在切点附近的空格处断开，中文没有空格时按字符切分
  if (chars[cut] !== ' ' && chars[cut - 1] !== ' ') {
    const reach = Math.max(1, Math.floor(chars.length / 4))
    for (let offset = 1; offset <= reach; offset += 1) {
      if (chars[cut + offset] === ' ') {
        cut += offset
        break
      }
      if (chars[cut - offset] === ' ') {
        cut = cut - offset + 1
        break
      }
    }
  }
  return [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()]
}

/** 将一条字幕拆分为两条，默认按时间中点拆分，正文按比例分配 */
export function splitCueAt(
  cue: EditableSubtitleCue,
  at?: number,
): [EditableSubtitleCue, EditableSubtitleCue] {
  const duration = cue.end - cue.start
  if (duration < 2) {
    return [
      { ...cue },
      { ...cue, id: nextCueId(), start: cue.end, end: cue.end, text: '' },
    ]
  }
  const requested = at ?? cue.start + Math.round(duration / 2)
  const splitAt = Math.min(Math.max(Math.round(requested), cue.start + 1), cue.end - 1)
  const [firstText, secondText] = splitCueText(cue.text, (splitAt - cue.start) / duration)
  return [
    { ...cue, start: cue.start, end: splitAt, text: firstText },
    { id: nextCueId(), start: splitAt, end: cue.end, text: secondText },
  ]
}

/** 合并两条字幕，时间范围取并集，正文按行拼接 */
export function mergeCuePair(
  first: EditableSubtitleCue,
  second: EditableSubtitleCue,
): EditableSubtitleCue {
  const firstText = first.text.replace(/\r\n?/g, '\n').trim()
  const secondText = second.text.replace(/\r\n?/g, '\n').trim()
  return {
    id: first.id,
    start: Math.min(first.start, second.start),
    end: Math.max(first.end, second.end),
    text: [firstText, secondText].filter(Boolean).join('\n'),
  }
}

/** 去除 ASS 覆盖标签与 HTML / WebVTT 样式标签，保留正文与换行 */
export function stripSubtitleStyleTags(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/\{\s*\}/g, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, '')
}

/** 清理单条字幕正文：去除样式标签、解码实体、折叠空白并删除空行 */
export function cleanSubtitleText(text: string): string {
  // 单次解码：避免 &amp;#65; 被重复解码，越界码点由 entities 归一为替换字符而不抛错
  return decodeHTML(stripSubtitleStyleTags(text))
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
}

/** 清理全部字幕正文，时间轴保持不变 */
export function cleanSubtitleCues(
  cues: readonly EditableSubtitleCue[],
): EditableSubtitleCue[] {
  return cues.map((cue) => ({ ...cue, text: cleanSubtitleText(cue.text) }))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function countMatches(text: string, pattern: RegExp): number {
  const regex = new RegExp(pattern.source, pattern.flags)
  let count = 0
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    count += 1
    if (match[0] === '') regex.lastIndex += 1
  }
  return count
}

/** 在全部字幕正文中查找替换；正则无效时抛出 SyntaxError */
export function replaceInSubtitles(
  cues: readonly EditableSubtitleCue[],
  find: string,
  replacement: string,
  options: SubtitleReplaceOptions = {},
): SubtitleReplaceResult {
  if (!find) return { cues: cues.map((cue) => ({ ...cue })), count: 0 }
  const flags = options.matchCase ? 'g' : 'gi'
  const pattern = options.useRegex ? new RegExp(find, flags) : new RegExp(escapeRegExp(find), flags)
  // 普通文本替换时 $ 按字面输出，正则模式保留 $1 等捕获组语义
  const template = options.useRegex ? replacement : replacement.replace(/\$/g, '$$$$')
  let count = 0
  const next = cues.map((cue) => {
    const hits = countMatches(cue.text, pattern)
    if (!hits) return { ...cue }
    count += hits
    return { ...cue, text: cue.text.replace(pattern, template) }
  })
  return { cues: next, count }
}
