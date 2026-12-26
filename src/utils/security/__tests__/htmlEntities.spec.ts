import { describe, expect, it } from 'vitest'
import { decodeHtmlEntities, encodeHtmlEntities } from '@/utils/security/htmlEntities'

describe('encodeHtmlEntities', () => {
  it('命名格式编码特殊字符与非 ASCII，缺失命名实体时回退为十进制', () => {
    expect(encodeHtmlEntities('© < > & " \' 中文 😀 é — \u00A0')).toBe(
      '&copy; &lt; &gt; &amp; &quot; &apos; &#20013;&#25991; &#128512; &eacute; &mdash; &nbsp;',
    )
    expect(encodeHtmlEntities('abc#123')).toBe('abc#123')
  })

  it('仅编码特殊字符时保留非 ASCII 字符', () => {
    expect(encodeHtmlEntities('© <a href="x">你 & 我</a>', { specialOnly: true })).toBe(
      '© &lt;a href=&quot;x&quot;&gt;你 &amp; 我&lt;/a&gt;',
    )
    expect(encodeHtmlEntities("it's", { specialOnly: true })).toBe('it&apos;s')
  })

  it('十进制格式编码特殊字符与非 ASCII', () => {
    expect(encodeHtmlEntities('© < > & " \' 中 😀', { style: 'decimal' })).toBe(
      '&#169; &#60; &#62; &#38; &#34; &#39; &#20013; &#128512;',
    )
    expect(encodeHtmlEntities('© 中 <', { style: 'decimal', specialOnly: true })).toBe('© 中 &#60;')
  })

  it('十六进制格式支持大小写', () => {
    expect(encodeHtmlEntities('© < 中 😀', { style: 'hex' })).toBe(
      '&#xA9; &#x3C; &#x4E2D; &#x1F600;',
    )
    expect(encodeHtmlEntities('© < 中 😀', { style: 'hex', uppercase: false })).toBe(
      '&#xa9; &#x3c; &#x4e2d; &#x1f600;',
    )
    expect(encodeHtmlEntities('© 中', { style: 'hex', specialOnly: true })).toBe('© 中')
  })

  it('非 ASCII 的 Emoji 与常见符号命名实体', () => {
    expect(encodeHtmlEntities('€…™®°±×÷')).toBe('&euro;&mldr;&trade;&reg;&deg;&pm;&times;&div;')
  })
})

describe('decodeHtmlEntities', () => {
  it('解码命名实体与十进制、十六进制数字实体', () => {
    expect(
      decodeHtmlEntities(
        '&copy; &#169; &#xA9; &#x1F600; &amp; &lt; &gt; &quot; &apos; &nbsp; &euro; &hellip;',
      ),
    ).toBe('© © © 😀 & < > " \' \u00A0 € …')
  })

  it('十六进制前缀 x 不区分大小写', () => {
    expect(decodeHtmlEntities('&#X41;&#x42;')).toBe('AB')
  })

  it('兼容省略分号的旧式实体', () => {
    expect(decodeHtmlEntities('&copy &lt &amp')).toBe('© < &')
  })

  it('只解码一次，不递归处理结果', () => {
    expect(decodeHtmlEntities('&amp;lt;')).toBe('&lt;')
  })

  it('无法识别的实体与非法数字实体保持原样', () => {
    expect(decodeHtmlEntities('&unknown; &#xZZ; &foo;')).toBe('&unknown; &#xZZ; &foo;')
  })

  it('越界数字实体替换为替换字符', () => {
    expect(decodeHtmlEntities('&#0;')).toBe('\uFFFD')
  })
})

describe('HTML 实体往返', () => {
  const sample = '© <div class="a">你好 & 世界 😀</div>'

  it('十进制与十六进制编码可还原', () => {
    const decimal = encodeHtmlEntities(sample, { style: 'decimal' })
    expect(decodeHtmlEntities(decimal)).toBe(sample)
    const hex = encodeHtmlEntities(sample, { style: 'hex' })
    expect(decodeHtmlEntities(hex)).toBe(sample)
  })

  it('命名格式编码可还原普通文本', () => {
    const sampleText = '© & < > " \' 中文 😀 é —'
    expect(decodeHtmlEntities(encodeHtmlEntities(sampleText))).toBe(sampleText)
  })
})
