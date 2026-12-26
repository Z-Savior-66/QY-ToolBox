import { describe, expect, it } from 'vitest'
import { buildHtmlDocument } from '@/utils/office/markdown'

describe('buildHtmlDocument', () => {
  it('生成带样式与转义标题的完整 HTML 文档', () => {
    const html = buildHtmlDocument('My <Title> & "Q"', '<h1>正文</h1>')
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('<meta charset="UTF-8" />')
    expect(html).toContain('<title>My &lt;Title&gt; &amp; &quot;Q&quot;</title>')
    expect(html).toContain('<main><article>\n<h1>正文</h1>\n</article></main>')
  })

  it('保留正文原始 HTML', () => {
    const body = '<p class="lead">Hello</p>'
    expect(buildHtmlDocument('标题', body)).toContain(body)
  })
})
