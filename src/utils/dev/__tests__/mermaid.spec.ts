import { describe, expect, it } from 'vitest'
import {
  MERMAID_EXPORT_BACKGROUND,
  MERMAID_PNG_SCALES,
  MERMAID_TEMPLATE_IDS,
  buildExportSvg,
  buildMermaidConfig,
  computeExportSize,
  describeMermaidError,
  getMermaidTemplate,
  getMermaidTemplates,
  renderMermaidDiagram,
} from '@/utils/dev/mermaid'

describe('Mermaid 模板', () => {
  it('包含六类内置模板且中英文内容不同', () => {
    expect(MERMAID_TEMPLATE_IDS).toEqual([
      'flowchart',
      'sequence',
      'class',
      'state',
      'gantt',
      'mindmap',
    ])
    const zh = getMermaidTemplates('zh')
    const en = getMermaidTemplates('en')
    expect(zh.map((item) => item.id)).toEqual([...MERMAID_TEMPLATE_IDS])
    expect(en.map((item) => item.id)).toEqual([...MERMAID_TEMPLATE_IDS])
    for (const item of zh) {
      expect(item.code.trim().length).toBeGreaterThan(0)
      expect(en.find((template) => template.id === item.id)?.code).not.toBe(item.code)
    }
  })

  it('每个模板以对应的 Mermaid 图表声明开头', () => {
    const prefixes: Record<string, string> = {
      flowchart: 'flowchart ',
      sequence: 'sequenceDiagram',
      class: 'classDiagram',
      state: 'stateDiagram-v2',
      gantt: 'gantt',
      mindmap: 'mindmap',
    }
    for (const locale of ['zh', 'en'] as const) {
      for (const item of getMermaidTemplates(locale)) {
        expect(item.code.startsWith(prefixes[item.id] ?? '')).toBe(true)
      }
    }
  })

  it('按模板 id 读取源码', () => {
    expect(getMermaidTemplate('zh', 'sequence')).toContain('sequenceDiagram')
    expect(getMermaidTemplate('en', 'gantt')).toContain('Project plan')
  })
})

describe('buildMermaidConfig', () => {
  it('按主题生成 default / dark 配置', () => {
    const light = buildMermaidConfig('light')
    expect(light.theme).toBe('default')
    expect(light.securityLevel).toBe('strict')
    expect(light.startOnLoad).toBe(false)
    expect(typeof light.fontFamily).toBe('string')
    expect(buildMermaidConfig('dark').theme).toBe('dark')
  })
})

describe('buildExportSvg', () => {
  const source =
    '<svg xmlns="http://www.w3.org/2000/svg" id="d" viewBox="0 0 100 50" width="100%" style="max-width:100px;--_a:red"><g/></svg>'

  it('写入显式宽高、移除 max-width 并按 viewBox 插入背景矩形', () => {
    const exported = buildExportSvg(source, { width: 200, height: 100, background: '#ffffff' })
    expect(exported).toContain('width="200"')
    expect(exported).toContain('height="100"')
    expect(exported).not.toContain('max-width')
    expect(exported).toContain('style="--_a:red"')
    expect(exported).toContain(
      '<rect x="0" y="0" width="100" height="50" fill="#ffffff"/><g/></svg>',
    )
  })

  it('非零与负起点 viewBox 按画布坐标铺底，避免漏出背景', () => {
    const shifted = buildExportSvg(
      '<svg viewBox="-20 -10 300 150"><g/></svg>',
      { background: '#000000' },
    )
    expect(shifted).toContain('<rect x="-20" y="-10" width="300" height="150" fill="#000000"/>')
    const commaSeparated = buildExportSvg(
      '<svg viewBox="10,20,120.5,80"><g/></svg>',
      { background: '#ffffff' },
    )
    expect(commaSeparated).toContain(
      '<rect x="10" y="20" width="120.5" height="80" fill="#ffffff"/>',
    )
  })

  it('没有有效 viewBox 时使用百分比背景矩形', () => {
    const exported = buildExportSvg('<svg width="100" height="50"><g/></svg>', {
      background: '#ffffff',
    })
    expect(exported).toContain('<rect width="100%" height="100%" fill="#ffffff"/>')
  })

  it('缺少 xmlns 时自动补全，不传背景时不插入矩形', () => {
    const exported = buildExportSvg('<svg viewBox="0 0 10 10"><g/></svg>', { width: 10, height: 10 })
    expect(exported).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(exported).not.toContain('<rect')
  })

  it('转义背景色属性', () => {
    const exported = buildExportSvg('<svg></svg>', { background: '" onload="x' })
    expect(exported).toContain('fill="&quot; onload=&quot;x"')
  })

  it('非 SVG 文本原样返回', () => {
    expect(buildExportSvg('  not svg  ')).toBe('not svg')
  })
})

describe('computeExportSize', () => {
  it('按倍率放大并取整', () => {
    expect(computeExportSize(400, 300, 2)).toEqual({
      width: 800,
      height: 600,
      scale: 2,
      clamped: false,
    })
    expect(computeExportSize(370.4, 200, 1.5)).toEqual({
      width: 555,
      height: 300,
      scale: 1.5,
      clamped: false,
    })
  })

  it('超过最大边长时等比缩小', () => {
    const size = computeExportSize(5000, 3000, 4, 12000)
    expect(size).toEqual({ width: 12000, height: 7200, scale: 2.4, clamped: true })
  })

  it('非法倍率回退为 1', () => {
    expect(computeExportSize(100, 50, 0).scale).toBe(1)
    expect(computeExportSize(100, 50, Number.NaN).width).toBe(100)
  })

  it('提供常用导出倍率与背景色', () => {
    expect([...MERMAID_PNG_SCALES]).toEqual([1, 2, 3, 4])
    expect(MERMAID_EXPORT_BACKGROUND.light).toBe('#ffffff')
    expect(MERMAID_EXPORT_BACKGROUND.dark).toMatch(/^#[0-9a-f]{6}$/i)
  })
})

describe('describeMermaidError', () => {
  it('提取 MermaidError 的字段', () => {
    const description = describeMermaidError({
      code: 'SYNTAX',
      message: ' Error at line 2 ',
      line: 2,
      column: 5,
    })
    expect(description).toEqual({ code: 'SYNTAX', message: 'Error at line 2', line: 2, column: 5 })
  })

  it('兼容普通异常与字符串', () => {
    expect(describeMermaidError(new Error('boom'))).toEqual({ message: 'boom' })
    expect(describeMermaidError('bad')).toEqual({ message: 'bad' })
  })
})

describe('renderMermaidDiagram（真实渲染）', () => {
  it('渲染浅色与深色流程图并返回尺寸', async () => {
    const code = 'flowchart TD\n  A[开始] --> B[结束]'
    const light = await renderMermaidDiagram(code, 'light', 'spec-light')
    expect(light.svg).toContain('<svg')
    expect(light.width).toBeGreaterThan(0)
    expect(light.height).toBeGreaterThan(0)
    const dark = await renderMermaidDiagram(code, 'dark', 'spec-dark')
    expect(dark.svg).toContain('<svg')
    expect(dark.svg).not.toBe(light.svg)
    expect(dark.svg).toContain('</svg>')
  })

  it('中英文六类内置模板均可渲染', async () => {
    for (const locale of ['zh', 'en'] as const) {
      for (const template of getMermaidTemplates(locale)) {
        const result = await renderMermaidDiagram(
          template.code,
          'light',
          `spec-${locale}-${template.id}`,
        )
        expect(result.svg).toContain('<svg')
        expect(result.width).toBeGreaterThan(0)
      }
    }
  })

  it('语法错误携带错误码与行列信息', async () => {
    let caught: unknown
    try {
      await renderMermaidDiagram('flowchart TD\n  A --> ', 'light', 'spec-invalid')
    } catch (error) {
      caught = error
    }
    const description = describeMermaidError(caught)
    expect(description.code).toBe('SYNTAX')
    expect(description.line).toBe(2)
    expect(typeof description.column).toBe('number')
  })
})
