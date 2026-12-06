/** Markdown 渲染与导出（marked + DOMPurify） */
let hookInstalled = false

export async function renderMarkdown(source: string): Promise<string> {
  const [{ marked }, purifyMod] = await Promise.all([import('marked'), import('dompurify')])
  const DOMPurify = purifyMod.default ?? purifyMod
  if (!hookInstalled) {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A' && node.hasAttribute('href')) {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer')
      }
    })
    hookInstalled = true
  }
  const html = await marked.parse(source, { gfm: true, breaks: true })
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })
}

export function buildHtmlDocument(title: string, body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; background: #f9fafb; color: #1f2937; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.75; }
  main { max-width: 820px; margin: 0 auto; padding: 40px 24px; }
  article { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px; }
  h1, h2, h3, h4 { line-height: 1.35; margin: 1.4em 0 0.6em; }
  h1 { font-size: 2em; margin-top: 0; }
  h2 { font-size: 1.5em; border-bottom: 1px solid #e5e7eb; padding-bottom: 0.3em; }
  h3 { font-size: 1.25em; }
  p, ul, ol, blockquote, table, pre { margin: 0.9em 0; }
  a { color: #2563eb; }
  blockquote { border-left: 4px solid #d1d5db; color: #6b7280; margin-left: 0; padding-left: 1em; }
  code { background: #f3f4f6; border-radius: 4px; padding: 0.15em 0.35em; font-size: 0.9em; }
  pre { background: #111827; color: #f9fafb; border-radius: 8px; padding: 16px; overflow: auto; }
  pre code { background: transparent; color: inherit; padding: 0; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #e5e7eb; padding: 8px 12px; text-align: left; }
  th { background: #f9fafb; }
  img { max-width: 100%; }
  hr { border: 0; border-top: 1px solid #e5e7eb; margin: 1.5em 0; }
</style>
</head>
<body>
<main><article>
${body}
</article></main>
</body>
</html>`
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
