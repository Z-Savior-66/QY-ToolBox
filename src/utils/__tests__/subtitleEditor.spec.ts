import { describe, expect, it } from 'vitest'
import {
  cleanSubtitleCues,
  cleanSubtitleText,
  createCue,
  detectSubtitleFormat,
  formatSubtitleTime,
  mergeCuePair,
  parseSubtitleEditor,
  parseSubtitleTime,
  replaceInSubtitles,
  scaleSubtitleSpeed,
  serializeSubtitles,
  shiftSubtitles,
  sortCuesByTime,
  splitCueAt,
  stripSubtitleStyleTags,
  SubtitleEditorParseError,
  type EditableSubtitleCue,
} from '@/utils/subtitleEditor'

function cue(start: number, end: number, text: string, id = `t-${start}-${end}`): EditableSubtitleCue {
  return { id, start, end, text }
}

function plain(cues: EditableSubtitleCue[]) {
  return cues.map(({ start, end, text }) => ({ start, end, text }))
}

describe('parseSubtitleTime / formatSubtitleTime', () => {
  it('解析 SRT / VTT / ASS 时间码与纯秒数', () => {
    expect(parseSubtitleTime('00:01:02,345')).toBe(62345)
    expect(parseSubtitleTime('00:01:02.345')).toBe(62345)
    expect(parseSubtitleTime('0:00:01.05')).toBe(1050)
    expect(parseSubtitleTime('1:02:03.4')).toBe(3723400)
    expect(parseSubtitleTime('01:02.5')).toBe(62500)
    expect(parseSubtitleTime('00:00:01')).toBe(1000)
    expect(parseSubtitleTime('12.5')).toBe(12500)
    expect(parseSubtitleTime('90')).toBe(90000)
  })

  it('拒绝无效时间', () => {
    expect(parseSubtitleTime('')).toBeNaN()
    expect(parseSubtitleTime('abc')).toBeNaN()
    expect(parseSubtitleTime('00:60:00')).toBeNaN()
    expect(parseSubtitleTime('00:00:60')).toBeNaN()
    expect(parseSubtitleTime('-1')).toBeNaN()
  })

  it('按格式输出时间码', () => {
    expect(formatSubtitleTime(3723004, 'srt')).toBe('01:02:03,004')
    expect(formatSubtitleTime(3723004, 'vtt')).toBe('01:02:03.004')
    expect(formatSubtitleTime(3723004, 'ass')).toBe('1:02:03.00')
    expect(formatSubtitleTime(1234, 'ass')).toBe('0:00:01.23')
    expect(formatSubtitleTime(1999, 'ass')).toBe('0:00:02.00')
    expect(formatSubtitleTime(-500, 'srt')).toBe('00:00:00,000')
  })
})

describe('detectSubtitleFormat / parseSubtitleEditor', () => {
  it('自动识别 SRT、WebVTT 与 ASS', () => {
    expect(detectSubtitleFormat('\uFEFFWEBVTT\n\n00:01.000 --> 00:02.000\nHi')).toBe('vtt')
    expect(detectSubtitleFormat('1\n00:00:01,000 --> 00:00:02,000\nHi')).toBe('srt')
    expect(detectSubtitleFormat('[Script Info]\nTitle: demo')).toBe('ass')
    expect(detectSubtitleFormat('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi')).toBe(
      'ass',
    )
  })

  it('解析 SRT：处理 BOM、CRLF、多行正文并按开始时间排序', () => {
    const srt = `\uFEFF1\r\n00:00:05,000 --> 00:00:07,250\r\n<i>Hello</i>\r\nWorld\r\n\r\n2\r\n00:00:01,000 --> 00:00:03,500\r\nSecond\r\n`
    const parsed = parseSubtitleEditor(srt)
    expect(parsed.format).toBe('srt')
    expect(plain(parsed.cues)).toEqual([
      { start: 1000, end: 3500, text: 'Second' },
      { start: 5000, end: 7250, text: '<i>Hello</i>\nWorld' },
    ])
  })

  it('解析缺少空行分隔的 SRT', () => {
    const srt = [
      '1',
      '00:00:01,000 --> 00:00:02,000',
      'First',
      '2',
      '00:00:03,000 --> 00:00:04,000',
      'Second',
    ].join('\n')
    const parsed = parseSubtitleEditor(srt)
    expect(plain(parsed.cues)).toEqual([
      { start: 1000, end: 2000, text: 'First' },
      { start: 3000, end: 4000, text: 'Second' },
    ])
  })

  it('跳过结束时间不晚于开始时间的条目', () => {
    const srt = [
      '00:00:05,000 --> 00:00:04,000',
      'Bad',
      '',
      '00:00:01,000 --> 00:00:02,000',
      'Good',
    ].join('\n')
    expect(plain(parseSubtitleEditor(srt).cues)).toEqual([
      { start: 1000, end: 2000, text: 'Good' },
    ])
    expect(() => parseSubtitleEditor('00:00:05,000 --> 00:00:04,000\nBad')).toThrow(
      SubtitleEditorParseError,
    )
  })

  it('解析 WebVTT：跳过文件头、NOTE、STYLE 与时间轴设置', () => {
    const vtt = `WEBVTT - Demo
Kind: captions

NOTE comment
with --> arrow

STYLE
::cue { color: red }

intro
00:01.000 --> 00:03.500 align:start position:10%
<v Speaker>Hello</v>
second line

00:00:04.000 --> 00:00:06.000
Bye
`
    const parsed = parseSubtitleEditor(vtt)
    expect(parsed.format).toBe('vtt')
    expect(plain(parsed.cues)).toEqual([
      { start: 1000, end: 3500, text: '<v Speaker>Hello</v>\nsecond line' },
      { start: 4000, end: 6000, text: 'Bye' },
    ])
  })

  it('解析 ASS：读取 Events 中的 Dialogue，转换换行与硬空格', () => {
    const ass = `[Script Info]
Title: Demo

[V4+ Styles]
Format: Name, Fontname, Fontsize
Style: Default,Arial,48

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:10.50,0:00:12.00,Default,,0,0,0,,Hello, world!\\NSecond line
Comment: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Ignored
Dialogue: 0,0:00:02.00,0:00:03.00,Default,,0,0,0,,{\\an8}Top\\hline
`
    const parsed = parseSubtitleEditor(ass)
    expect(parsed.format).toBe('ass')
    expect(plain(parsed.cues)).toEqual([
      { start: 2000, end: 3000, text: '{\\an8}Top line' },
      { start: 10500, end: 12000, text: 'Hello, world!\nSecond line' },
    ])
  })

  it('解析无节头的纯 Dialogue 片段，并支持自定义 Format', () => {
    const fragment = [
      'Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,第一句',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      'Dialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,第二句,含逗号',
    ].join('\n')
    const parsed = parseSubtitleEditor(fragment)
    expect(parsed.format).toBe('ass')
    expect(plain(parsed.cues)).toEqual([
      { start: 1000, end: 2500, text: '第一句' },
      { start: 3000, end: 4000, text: '第二句,含逗号' },
    ])

    // 其他节内的 Dialogue 仍应忽略
    const withOtherSection = `[Script Info]
Title: Demo
Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,不应解析
[Events]
Dialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,应解析
`
    expect(plain(parseSubtitleEditor(withOtherSection).cues)).toEqual([
      { start: 3000, end: 4000, text: '应解析' },
    ])
  })

  it('指定格式与内容不符时回退到自动识别', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\nHi\n'
    const parsed = parseSubtitleEditor(srt, 'ass')
    expect(parsed.format).toBe('srt')
    expect(parsed.cues).toHaveLength(1)
  })

  it('空内容或无法识别的内容抛出解析错误', () => {
    expect(() => parseSubtitleEditor('')).toThrow(SubtitleEditorParseError)
    expect(() => parseSubtitleEditor('   \n  ')).toThrow(SubtitleEditorParseError)
    expect(() => parseSubtitleEditor('just some text')).toThrow(SubtitleEditorParseError)
  })
})

describe('serializeSubtitles', () => {
  it('导出 SRT 并按开始时间排序', () => {
    const cues = [cue(5000, 7000, 'B\nLine2'), cue(1000, 2000, 'A')]
    expect(serializeSubtitles(cues, 'srt')).toBe(
      [
        '1',
        '00:00:01,000 --> 00:00:02,000',
        'A',
        '',
        '2',
        '00:00:05,000 --> 00:00:07,000',
        'B',
        'Line2',
        '',
      ].join('\n'),
    )
  })

  it('导出 WebVTT', () => {
    const cues = [cue(1000, 2000, 'A'), cue(5000, 7000, 'B\nLine2')]
    expect(serializeSubtitles(cues, 'vtt')).toBe(
      [
        'WEBVTT',
        '',
        '1',
        '00:00:01.000 --> 00:00:02.000',
        'A',
        '',
        '2',
        '00:00:05.000 --> 00:00:07.000',
        'B',
        'Line2',
        '',
      ].join('\n'),
    )
  })

  it('导出 ASS：包含默认样式与 Dialogue 事件', () => {
    const output = serializeSubtitles(
      [cue(1000, 2000, 'A'), cue(5000, 7000, 'B\nLine2')],
      'ass',
    )
    expect(output).toContain('[Script Info]')
    expect(output).toContain('[V4+ Styles]')
    expect(output).toContain('[Events]')
    expect(output).toContain('Style: Default,')
    expect(output).toContain('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,A')
    expect(output).toContain('Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0,0,0,,B\\NLine2')
    expect(output.endsWith('\n')).toBe(true)
  })

  it('导出 ASS：厘秒精度不足时仍保留非零时长', () => {
    const output = serializeSubtitles([cue(100, 104, '短')], 'ass')
    expect(output).toContain('Dialogue: 0,0:00:00.10,0:00:00.11,Default,,0,0,0,,短')
    const parsed = parseSubtitleEditor(output, 'ass')
    expect(parsed.cues).toHaveLength(1)
    expect(parsed.cues[0].end).toBeGreaterThan(parsed.cues[0].start)
  })

  it('导出后重新解析可还原时间轴与正文', () => {
    const cues = [cue(1250, 4321, 'Hello\nWorld'), cue(5000, 6250, 'Bye')]
    for (const format of ['srt', 'vtt'] as const) {
      const parsed = parseSubtitleEditor(serializeSubtitles(cues, format), format)
      expect(plain(parsed.cues)).toEqual(plain(cues))
    }
    const assCues = [cue(1250, 4320, 'Hello\nWorld'), cue(5000, 6250, 'Bye')]
    const parsedAss = parseSubtitleEditor(serializeSubtitles(assCues, 'ass'), 'ass')
    expect(plain(parsedAss.cues)).toEqual(plain(assCues))
  })

  it('导出空列表时返回最小有效内容', () => {
    expect(serializeSubtitles([], 'srt')).toBe('')
    expect(serializeSubtitles([], 'vtt')).toBe('WEBVTT\n')
    expect(serializeSubtitles([], 'ass')).toContain('[Events]')
  })
})

describe('时间轴调整', () => {
  it('整体延后与提前，负向越界时保持原时长并截到 0', () => {
    const cues = [cue(1000, 3000, 'A'), cue(5000, 7000, 'B')]
    expect(plain(shiftSubtitles(cues, 1500))).toEqual([
      { start: 2500, end: 4500, text: 'A' },
      { start: 6500, end: 8500, text: 'B' },
    ])
    expect(plain(shiftSubtitles(cues, -2000))).toEqual([
      { start: 0, end: 2000, text: 'A' },
      { start: 3000, end: 5000, text: 'B' },
    ])
    expect(plain(cues)).toEqual([
      { start: 1000, end: 3000, text: 'A' },
      { start: 5000, end: 7000, text: 'B' },
    ])
  })

  it('按倍速缩放时间轴：2× 减半、0.5× 加倍', () => {
    const cues = [cue(1000, 3000, 'A'), cue(5000, 7000, 'B')]
    expect(plain(scaleSubtitleSpeed(cues, 2))).toEqual([
      { start: 500, end: 1500, text: 'A' },
      { start: 2500, end: 3500, text: 'B' },
    ])
    expect(plain(scaleSubtitleSpeed(cues, 0.5))).toEqual([
      { start: 2000, end: 6000, text: 'A' },
      { start: 10000, end: 14000, text: 'B' },
    ])
  })

  it('高倍速缩放后仍保持正时长，不产生零时长字幕', () => {
    const cues = [cue(0, 1, 'A'), cue(10, 11, 'B'), cue(1000, 1001, 'C')]
    expect(plain(scaleSubtitleSpeed(cues, 1000))).toEqual([
      { start: 0, end: 1, text: 'A' },
      { start: 0, end: 1, text: 'B' },
      { start: 1, end: 2, text: 'C' },
    ])
    for (const scaled of scaleSubtitleSpeed(cues, 1000)) {
      expect(scaled.end).toBeGreaterThan(scaled.start)
    }
  })

  it('非法倍速保持原样', () => {
    const cues = [cue(1000, 3000, 'A')]
    expect(plain(scaleSubtitleSpeed(cues, 0))).toEqual(plain(cues))
    expect(plain(scaleSubtitleSpeed(cues, -2))).toEqual(plain(cues))
    expect(plain(scaleSubtitleSpeed(cues, Number.NaN))).toEqual(plain(cues))
  })

  it('按开始时间稳定排序', () => {
    const first = cue(1000, 4000, 'A')
    const second = cue(1000, 2000, 'B')
    const third = cue(2000, 3000, 'C')
    const sorted = sortCuesByTime([third, first, second])
    expect(sorted.map((item) => item.id)).toEqual([first.id, second.id, third.id])
  })
})

describe('条目编辑', () => {
  it('按时间中点拆分单行中英文与多行字幕', () => {
    const english = splitCueAt(cue(0, 4000, 'Hello world'))
    expect(english[0]).toMatchObject({ start: 0, end: 2000, text: 'Hello' })
    expect(english[1]).toMatchObject({ start: 2000, end: 4000, text: 'world' })
    expect(english[0].id).toBe('t-0-4000')
    expect(english[1].id).not.toBe(english[0].id)

    const chinese = splitCueAt(cue(0, 4000, '你好世界'))
    expect(chinese.map((item) => item.text)).toEqual(['你好', '世界'])

    const multiline = splitCueAt(cue(0, 6000, 'a\nb\nc\nd'))
    expect(multiline[0]).toMatchObject({ start: 0, end: 3000, text: 'a\nb' })
    expect(multiline[1]).toMatchObject({ start: 3000, end: 6000, text: 'c\nd' })
  })

  it('按指定时间点拆分并限制在起止区间内', () => {
    const [first, second] = splitCueAt(cue(0, 10000, '1234567890'), 3000)
    expect(first).toMatchObject({ start: 0, end: 3000, text: '123' })
    expect(second).toMatchObject({ start: 3000, end: 10000, text: '4567890' })

    const [clampedFirst, clampedSecond] = splitCueAt(cue(0, 4000, 'abcd'), 0)
    expect(clampedFirst).toMatchObject({ start: 0, end: 1, text: 'a' })
    expect(clampedSecond).toMatchObject({ start: 1, end: 4000, text: 'bcd' })
  })

  it('合并两条字幕：时间取并集、正文按行拼接', () => {
    const first = cue(1000, 3000, 'Hello', 'first')
    const second = cue(3200, 5000, 'World')
    expect(mergeCuePair(first, second)).toEqual({
      id: 'first',
      start: 1000,
      end: 5000,
      text: 'Hello\nWorld',
    })
    expect(mergeCuePair(cue(4000, 5000, 'A'), cue(1000, 3000, 'B'))).toMatchObject({
      start: 1000,
      end: 5000,
      text: 'A\nB',
    })
    expect(mergeCuePair(cue(0, 1000, 'Only'), cue(1000, 2000, '  '))).toMatchObject({
      start: 0,
      end: 2000,
      text: 'Only',
    })
  })

  it('新建条目从给定时间开始并持续 2 秒', () => {
    const created = createCue(5000)
    expect(created.start).toBe(5000)
    expect(created.end).toBe(7000)
    expect(created.text).toBe('')
    expect(created.id).toBeTruthy()
    expect(createCue(-100)).toMatchObject({ start: 0, end: 2000 })
  })
})

describe('样式与空白清理', () => {
  it('去除 ASS 覆盖标签、HTML / WebVTT 样式标签并保留换行', () => {
    expect(
      stripSubtitleStyleTags(
        '{\\an8}<i>Hello</i> <font color="#fff">world</font><br>next<00:00:01.000>',
      ),
    ).toBe('Hello world\nnext')
  })

  it('解码实体、折叠空白并删除空行', () => {
    expect(
      cleanSubtitleText(
        '  <i>Hello</i>   world  \n\n  {\\pos(1,2)}Tom &amp; Jerry&nbsp; ',
      ),
    ).toBe('Hello world\nTom & Jerry')
    expect(cleanSubtitleText('<c.yellow>中文&nbsp;&nbsp;字幕</c>')).toBe('中文 字幕')
  })

  it('实体只解码一次，越界码点不抛错', () => {
    expect(cleanSubtitleText('&amp;#65; &amp;lt;')).toBe('&#65; &lt;')
    expect(cleanSubtitleText('&#x41; &#65; &apos;quote&apos; &quot;x&quot;')).toBe(
      'A A \'quote\' "x"',
    )
    expect(cleanSubtitleText('越界 &#x110000; 与 &#999999999;')).toBe('越界 \uFFFD 与 \uFFFD')
  })

  it('批量清理正文但保留条目 ID 与时间轴', () => {
    const cues = [cue(1000, 2000, ' <b>Hi</b> '), cue(3000, 4000, '{\\an8}Top')]
    const cleaned = cleanSubtitleCues(cues)
    expect(cleaned.map(({ id, start, end, text }) => ({ id, start, end, text }))).toEqual([
      { id: cues[0].id, start: 1000, end: 2000, text: 'Hi' },
      { id: cues[1].id, start: 3000, end: 4000, text: 'Top' },
    ])
  })
})

describe('replaceInSubtitles', () => {
  it('默认忽略大小写并统计替换次数', () => {
    const cues = [cue(0, 1000, 'Hello world'), cue(1000, 2000, 'hello there'), cue(2000, 3000, 'Bye')]
    const result = replaceInSubtitles(cues, 'hello', 'Hi')
    expect(result.count).toBe(2)
    expect(result.cues.map((item) => item.text)).toEqual(['Hi world', 'Hi there', 'Bye'])
    expect(cues[0].text).toBe('Hello world')
  })

  it('支持区分大小写与普通文本中的 $ 字面替换', () => {
    const cues = [cue(0, 1000, 'Hello world')]
    expect(replaceInSubtitles(cues, 'hello', 'Hi', { matchCase: true }).count).toBe(0)
    const literal = replaceInSubtitles(cues, 'world', '$&')
    expect(literal.cues[0].text).toBe('Hello $&')
    expect(literal.count).toBe(1)
  })

  it('支持正则表达式与捕获组替换', () => {
    const cues = [cue(0, 1000, 'Hello world'), cue(1000, 2000, 'single')]
    const result = replaceInSubtitles(cues, '(\\w+) (\\w+)', '$2 $1', { useRegex: true })
    expect(result.count).toBe(1)
    expect(result.cues[0].text).toBe('world Hello')
    expect(result.cues[1].text).toBe('single')
  })

  it('查找内容为空时不替换，正则无效时抛出错误', () => {
    const cues = [cue(0, 1000, 'Hello')]
    expect(replaceInSubtitles(cues, '', 'x')).toMatchObject({ count: 0 })
    expect(() => replaceInSubtitles(cues, '[', 'x', { useRegex: true })).toThrow(SyntaxError)
  })
})
