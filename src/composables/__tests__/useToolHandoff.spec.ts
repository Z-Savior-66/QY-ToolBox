import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import {
  consumeHandoff,
  createBlobHandoffBuilder,
  createHandoffPayload,
  getHandoffTargets,
  HANDOFF_RECOMMENDATIONS,
  peekHandoff,
  registerToolNavigator,
  resetHandoff,
  sendToolHandoff,
  useHandoffTarget,
  type HandoffKind,
  type HandoffMeta,
} from '../useToolHandoff'
import { TOOL_ENTRY_MAP } from '@/utils/toolIndex'

const scopes: EffectScope[] = []

function createScope() {
  const scope = effectScope()
  scopes.push(scope)
  return scope
}

afterEach(() => {
  while (scopes.length) scopes.pop()?.stop()
  resetHandoff()
  registerToolNavigator(null)
  vi.restoreAllMocks()
})

describe('createHandoffPayload', () => {
  it('把 Blob 包装为 File 并保留类型', () => {
    const blob = new Blob(['abc'], { type: 'image/webp' })
    const payload = createHandoffPayload({ kind: 'image', files: [blob], name: 'result.webp' })
    expect(payload).not.toBeNull()
    expect(payload?.files).toHaveLength(1)
    const file = payload!.files[0]
    expect(file).toBeInstanceOf(File)
    expect(file.name).toBe('result.webp')
    expect(file.type).toBe('image/webp')
    expect(file.size).toBe(3)
  })

  it('保留已有 File 的文件名与类型', () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const payload = createHandoffPayload({ kind: 'text', files: [file] })
    expect(payload?.files[0]).toBe(file)
    expect(payload?.name).toBe('notes.txt')
    expect(payload?.mime).toBe('text/plain')
  })

  it('多文件 Blob 按序号生成带扩展名的名称', () => {
    const png = new Blob(['p'], { type: 'image/png' })
    const jpeg = new Blob(['j'], { type: 'image/jpeg' })
    const payload = createHandoffPayload({ kind: 'image', files: [png, jpeg] })
    expect(payload?.files.map((file) => file.name)).toEqual(['image-1.png', 'image-2.jpg'])
  })

  it('多文件 Blob 共用建议文件名时追加序号', () => {
    const parts = [
      new Blob(['1'], { type: 'image/png' }),
      new Blob(['2'], { type: 'image/png' }),
    ]
    const payload = createHandoffPayload({ kind: 'image', files: parts, name: 'page.png' })
    expect(payload?.files.map((file) => file.name)).toEqual(['page-1.png', 'page-2.png'])
  })

  it('支持纯文本载荷并使用类型默认名称与 MIME', () => {
    const payload = createHandoffPayload({ kind: 'json', text: '{"a":1}' })
    expect(payload).toEqual({
      kind: 'json',
      files: [],
      text: '{"a":1}',
      name: 'handoff.json',
      mime: 'application/json',
    })
  })

  it('同时保留文件与文本', () => {
    const file = new File(['x'], 'a.srt', { type: 'text/plain' })
    const payload = createHandoffPayload({
      kind: 'subtitle',
      files: [file],
      text: '1\n00:00:00,000 --> 00:00:01,000\nhi',
    })
    expect(payload?.files).toHaveLength(1)
    expect(payload?.text).toContain('hi')
  })

  it('无有效产物或类型非法时返回 null', () => {
    expect(createHandoffPayload({ kind: 'text' })).toBeNull()
    expect(createHandoffPayload({ kind: 'text', text: '' })).toBeNull()
    expect(createHandoffPayload({ kind: 'image', files: [] })).toBeNull()
    expect(createHandoffPayload({ kind: 'unknown' as HandoffKind, text: 'x' })).toBeNull()
  })
})

describe('createBlobHandoffBuilder', () => {
  it('单个 Blob 使用建议文件名和回退 MIME', () => {
    let blob: Blob | null = new Blob(['img'])
    const build = createBlobHandoffBuilder('image', () => blob, {
      name: () => '结果.png',
    })
    expect(build()).toEqual({
      kind: 'image',
      files: [expect.anything()],
      mime: 'image/png',
      name: '结果.png',
    })
    const files = build().files as File[]
    expect(files[0].name).toBe('结果.png')
    expect(files[0].type).toBe('image/png')

    blob = null
    expect(() => build()).toThrow('没有可发送的结果')
  })

  it('支持自定义空结果提示与显式命名条目', () => {
    const empty = createBlobHandoffBuilder('audio', () => [], {
      emptyMessage: '任务尚未生成结果',
    })
    expect(() => empty()).toThrow('任务尚未生成结果')

    const build = createBlobHandoffBuilder('image', () => [
      { blob: new Blob(['a'], { type: 'image/webp' }), name: '第 1 页.webp' },
      { blob: new Blob(['b'], { type: 'image/png' }), name: '第 2 页.png' },
    ])
    const init = build()
    const files = init.files as File[]
    expect(files.map((file) => file.name)).toEqual(['第 1 页.webp', '第 2 页.png'])
    expect(files.map((file) => file.type)).toEqual(['image/webp', 'image/png'])
    expect(init.name).toBeUndefined()
  })

  it('多文件未命名时按序号生成名称并忽略空条目', () => {
    const build = createBlobHandoffBuilder('image', () => [
      null,
      new Blob(['1'], { type: 'image/png' }),
      { blob: new Blob(['2']), name: 'b.jpg' },
    ])
    const files = build().files as File[]
    expect(files.map((file) => file.name)).toEqual(['image-2.png', 'b.jpg'])
    expect(files[1].type).toBe('image/jpeg')
  })

  it('支持异步读取并保留文件名', async () => {
    const build = createBlobHandoffBuilder('image', async () => [
      { blob: new Blob(['1'], { type: 'image/png' }), name: '第 1 段.png' },
      { blob: new Blob(['2'], { type: 'image/png' }), name: '第 2 段.png' },
    ])
    const init = await build()
    expect((init.files as File[]).map((file) => file.name)).toEqual([
      '第 1 段.png',
      '第 2 段.png',
    ])
  })
})

describe('流转总线', () => {
  it('发送后通知导航器，载荷可查看但只能消费一次', () => {
    const navigator = vi.fn()
    registerToolNavigator(navigator)

    const envelope = sendToolHandoff(
      'video/subtitleEditor',
      { kind: 'subtitle', text: '1\n00:00:00,000 --> 00:00:01,000\nhi', name: 'a.srt' },
      'audio/transcribe',
    )
    expect(envelope?.target).toBe('video/subtitleEditor')
    expect(envelope?.source).toBe('audio/transcribe')
    expect(navigator).toHaveBeenCalledWith('video/subtitleEditor')

    expect(peekHandoff('video/subtitleEditor')?.id).toBe(envelope?.id)
    expect(peekHandoff('video/subtitle')).toBeNull()
    expect(consumeHandoff('video/subtitle')).toBeNull()
    expect(peekHandoff('video/subtitleEditor')).not.toBeNull()

    const payload = consumeHandoff('video/subtitleEditor')
    expect(payload?.text).toContain('hi')
    expect(payload?.name).toBe('a.srt')
    expect(peekHandoff()).toBeNull()
    expect(consumeHandoff('video/subtitleEditor')).toBeNull()
  })

  it('不指定目标时直接消费当前载荷', () => {
    sendToolHandoff('image/watermark', { kind: 'image', text: undefined, files: [new Blob(['x'], { type: 'image/png' })] })
    const payload = consumeHandoff()
    expect(payload?.files).toHaveLength(1)
    expect(peekHandoff()).toBeNull()
  })

  it('无效载荷不会入队也不会触发导航', () => {
    const navigator = vi.fn()
    registerToolNavigator(navigator)
    expect(sendToolHandoff('image/image', { kind: 'image', files: [] })).toBeNull()
    expect(navigator).not.toHaveBeenCalled()
    expect(peekHandoff()).toBeNull()
  })

  it('新发送会覆盖未消费的旧载荷', () => {
    sendToolHandoff('audio/format', { kind: 'audio', text: 'first' })
    const second = sendToolHandoff('audio/compress', { kind: 'audio', text: 'second' })
    expect(peekHandoff()?.id).toBe(second?.id)
    expect(peekHandoff()?.target).toBe('audio/compress')
  })
})

describe('useHandoffTarget', () => {
  it('匹配目标时自动载入并只消费一次', async () => {
    const received: string[] = []
    createScope().run(() => {
      useHandoffTarget('video/subtitleEditor', (payload) => {
        received.push(payload.text ?? '')
      })
    })

    sendToolHandoff('video/subtitleEditor', { kind: 'subtitle', text: 'cue-1' })
    await nextTick()
    expect(received).toEqual(['cue-1'])
    expect(peekHandoff()).toBeNull()

    sendToolHandoff('video/subtitleEditor', { kind: 'subtitle', text: 'cue-2' })
    await nextTick()
    expect(received).toEqual(['cue-1', 'cue-2'])
  })

  it('忽略发往其它工具的载荷', async () => {
    const handler = vi.fn()
    createScope().run(() => {
      useHandoffTarget('video/subtitle', handler)
    })

    sendToolHandoff('video/subtitleEditor', { kind: 'subtitle', text: 'a' })
    await nextTick()
    expect(handler).not.toHaveBeenCalled()
    expect(peekHandoff('video/subtitleEditor')).not.toBeNull()
  })

  it('支持动态目标 ID，并等待特性切换后再载入', async () => {
    const feature = ref<'textDiff' | 'textDedupe'>('textDedupe')
    const received: string[] = []
    createScope().run(() => {
      useHandoffTarget(
        () => (feature.value === 'textDiff' ? 'office/textDiff' : null),
        (payload) => {
          received.push(payload.text ?? '')
        },
      )
    })

    sendToolHandoff('office/textDiff', { kind: 'text', text: 'new-text' })
    await nextTick()
    expect(received).toEqual([])
    expect(peekHandoff('office/textDiff')).not.toBeNull()

    feature.value = 'textDiff'
    await nextTick()
    await nextTick()
    expect(received).toEqual(['new-text'])
    expect(peekHandoff()).toBeNull()
  })

  it('处理器抛错时仍清空载荷', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    createScope().run(() => {
      useHandoffTarget('audio/format', () => {
        throw new Error('boom')
      })
    })
    sendToolHandoff('audio/format', { kind: 'audio', text: 'x' })
    await nextTick()
    expect(consoleError).toHaveBeenCalled()
    expect(peekHandoff()).toBeNull()
  })
})

describe('推荐映射', () => {
  const targetsOf = (source: string, meta: HandoffMeta | null | undefined) =>
    getHandoffTargets(source, meta).map((item) => item.target)

  it('语音转文字 -> 字幕编辑 -> 视频字幕烧录', () => {
    expect(targetsOf('audio/transcribe', { kind: 'subtitle', count: 1 })).toEqual([
      'video/subtitleEditor',
    ])
    expect(targetsOf('video/subtitleEditor', { kind: 'subtitle', count: 1 })).toEqual([
      'video/subtitle',
    ])
    expect(targetsOf('audio/transcribe', { kind: 'text', count: 1 })).toEqual([])
    expect(targetsOf('video/subtitleEditor', { kind: 'subtitle' })).toEqual(['video/subtitle'])
  })

  it('PDF 转图 / 提取图片 / 长图切分 / 视频抽帧 -> 图片工具', () => {
    const sources = [
      'convert/pdfToImage',
      'doc/pdfExtractImages',
      'image/longSplit',
      'video/frames',
    ]
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'image', count: 1 })).toEqual([
        'image/image',
        'image/watermark',
        'image/color',
        'image/inpaint',
        'image/imageCrop',
      ])
      expect(targetsOf(source, { kind: 'image', count: 2 })).toEqual([
        'image/image',
        'image/watermark',
        'image/color',
        'image/stitch',
        'image/inpaint',
        'image/imageCrop',
      ])
    }
  })

  it('图片抠图 / 放大 / 消除 / 裁剪 / 调色 -> 证件照 / 水印 / 压缩 / 拼接 / 图片转 PDF', () => {
    const sources = [
      'image/cutout',
      'image/aiCutout',
      'image/aiUpscale',
      'image/inpaint',
      'image/imageCrop',
      'image/color',
    ]
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'image', count: 1 })).toEqual([
        'image/idPhoto',
        'image/watermark',
        'image/image',
        'convert/imageToPdf',
      ])
      expect(targetsOf(source, { kind: 'image', count: 2 })).toEqual([
        'image/watermark',
        'image/image',
        'image/stitch',
        'convert/imageToPdf',
      ])
    }
  })

  it('超过目标工具的单次文件上限时不推荐', () => {
    expect(targetsOf('image/color', { kind: 'image', count: 1 })).toContain('image/idPhoto')
    expect(targetsOf('image/color', { kind: 'image', count: 2 })).not.toContain('image/idPhoto')
  })

  it('音频裁剪 / 降噪 / 合并 / 变调 -> 格式转换 / 响度标准化 / 压缩 / 语音转文字', () => {
    const sources = ['audio/trim', 'audio/denoise', 'audio/merge', 'audio/speed']
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'audio', count: 1 })).toEqual([
        'audio/format',
        'audio/loudness',
        'audio/compress',
        'audio/transcribe',
      ])
      expect(targetsOf(source, { kind: 'video', count: 1 })).toEqual([])
    }
  })

  it('无推荐规则的音频工具不提供发送入口', () => {
    expect(targetsOf('audio/compress', { kind: 'audio', count: 1 })).toEqual([])
    expect(targetsOf('audio/loudness', { kind: 'audio', count: 1 })).toEqual([])
  })

  it('JSON 输出 -> 文本对比 / JSON 编辑器 / JSON 对比 / 编解码', () => {
    const sources = [
      'convert/excelToJson',
      'dev/yamlJson',
      'dev/xmlJson',
      'dev/tomlJson',
      'dev/jsonPath',
    ]
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'json', count: 1 })).toEqual([
        'office/textDiff',
        'office/jsonEditor',
        'dev/jsonDiff',
        'security/base64',
        'security/url',
      ])
    }
    // JSON 编辑器自身不作为下游目标，避免发送到自己
    expect(targetsOf('office/jsonEditor', { kind: 'json', count: 1 })).toEqual([
      'office/textDiff',
      'dev/jsonDiff',
      'security/base64',
      'security/url',
    ])
  })

  it('Markdown 输出 -> Markdown 编辑器 / 文本对比 / 编解码', () => {
    const sources = [
      'convert/pdfToMarkdown',
      'convert/wordToMarkdown',
      'convert/excelToMarkdown',
      'convert/htmlToMarkdown',
    ]
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'markdown', count: 1 })).toEqual([
        'office/textDiff',
        'office/markdownEditor',
        'security/base64',
        'security/url',
      ])
    }
    // Markdown 编辑器自身不作为下游目标，避免发送到自己
    expect(targetsOf('office/markdownEditor', { kind: 'markdown', count: 1 })).toEqual([
      'office/textDiff',
      'security/base64',
      'security/url',
    ])
  })

  it('文本输出 -> 文本对比 / 编解码', () => {
    const sources = [
      'convert/pdfToText',
      'convert/wordToTxt',
      'convert/excelToTxt',
      'convert/excelToCsv',
      'office/textDedupe',
      'office/imageOcr',
      'office/multiLangOcr',
      'office/zhConvert',
      'office/pinyin',
      'dev/jsonToCode',
    ]
    for (const source of sources) {
      expect(targetsOf(source, { kind: 'text', count: 1 })).toEqual([
        'office/textDiff',
        'security/base64',
        'security/url',
      ])
    }
    // 结构化转换反向输出（YAML / XML / TOML）按文本处理
    for (const source of ['dev/yamlJson', 'dev/xmlJson', 'dev/tomlJson']) {
      expect(targetsOf(source, { kind: 'text', count: 1 })).toEqual([
        'office/textDiff',
        'security/base64',
        'security/url',
      ])
    }
  })

  it('产物为空、类型不匹配或来源未知时不推荐目标', () => {
    expect(getHandoffTargets('image/aiCutout', null)).toEqual([])
    expect(getHandoffTargets('image/aiCutout', undefined)).toEqual([])
    expect(getHandoffTargets('image/aiCutout', { kind: 'image', count: 0 })).toEqual([])
    expect(getHandoffTargets('not/exist', { kind: 'image', count: 1 })).toEqual([])
    expect(getHandoffTargets('', { kind: 'image', count: 1 })).toEqual([])
  })

  it('所有来源与目标均为有效工具 ID，且同一类型下不重复推荐', () => {
    const kinds: HandoffKind[] = [
      'image',
      'audio',
      'video',
      'subtitle',
      'pdf',
      'text',
      'json',
      'markdown',
    ]
    for (const [source, rules] of Object.entries(HANDOFF_RECOMMENDATIONS)) {
      expect(TOOL_ENTRY_MAP.has(source), `来源 ${source} 不存在`).toBe(true)
      for (const rule of rules) {
        expect(kinds).toContain(rule.kind)
        for (const item of rule.targets) {
          expect(TOOL_ENTRY_MAP.has(item.target), `目标 ${item.target} 不存在`).toBe(true)
        }
        const resolved = targetsOf(source, { kind: rule.kind, count: 10 })
        expect(new Set(resolved).size).toBe(resolved.length)
        expect(resolved).not.toContain(source)
      }
    }
  })
})
