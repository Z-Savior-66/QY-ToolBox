/** 网页与 Markdown 互转：turndown / marked */
import {
  ConvertError,
  bytesToBlob,
  readFileText,
  safeBase,
  type ConvertOutput,
  type ProgressFn,
} from './common'

/** 没有表头单元格的表格补一个 th 首行，便于 GFM 输出 Markdown 表格 */
export function normalizeTableHeadings(html: string): string {
  if (!/<table[\s>]/i.test(html)) return html
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html')
  const root = doc.getElementById('root')
  if (!root) return html
  for (const table of Array.from(root.querySelectorAll('table'))) {
    for (const paragraph of Array.from(table.querySelectorAll('td p, th p'))) {
      paragraph.replaceWith(...Array.from(paragraph.childNodes))
    }
    for (const br of Array.from(table.querySelectorAll('td br, th br'))) {
      br.replaceWith(doc.createTextNode(' '))
    }
    if (table.querySelector('th')) continue
    const row = table.querySelector('tr')
    if (!row) continue
    const cells = Array.from(row.children)
    if (!cells.length || cells.some((cell) => cell.tagName !== 'TD')) continue
    for (const cell of cells) {
      const header = doc.createElement('th')
      header.innerHTML = cell.innerHTML
      for (const attribute of ['colspan', 'rowspan', 'align']) {
        if (cell.hasAttribute(attribute)) header.setAttribute(attribute, cell.getAttribute(attribute) ?? '')
      }
      cell.replaceWith(header)
    }
  }
  return root.innerHTML
}

export async function htmlToMarkdown(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const html = await readFileText(file)
  if (!html.trim()) throw new ConvertError('empty')
  const TurndownService = (await import('turndown')).default
  const { gfm } = await import('turndown-plugin-gfm')
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  })
  service.use(gfm)
  const markdown = service
    .turndown(normalizeTableHeadings(html))
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!markdown) throw new ConvertError('empty')
  onProgress?.(1)
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(`${markdown}\n`),
      'text/markdown;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '网页')}.md`,
  }
}

function htmlDocument(title: string, body: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>
body{max-width:860px;margin:40px auto;padding:0 24px;font-family:"Microsoft YaHei","PingFang SC",Arial,sans-serif;font-size:15px;line-height:1.8;color:#1f2937;background:#fff}
h1,h2,h3,h4{line-height:1.4;margin:1.4em 0 .6em}
h1{font-size:30px;border-bottom:1px solid #e5e7eb;padding-bottom:.3em}
h2{font-size:23px;border-bottom:1px solid #e5e7eb;padding-bottom:.25em}
h3{font-size:19px}
p{margin:.8em 0}
img{max-width:100%;height:auto}
table{border-collapse:collapse;margin:1em 0;max-width:100%}
td,th{border:1px solid #d1d5db;padding:6px 12px}
th{background:#f3f4f6;font-weight:600}
blockquote{margin:1em 0;padding:.4em 1em;border-left:3px solid #d1d5db;color:#4b5563;background:#f9fafb}
pre{background:#f6f8fa;padding:14px 16px;border-radius:8px;overflow:auto;line-height:1.55}
code{font-family:Consolas,"Courier New",monospace;font-size:.92em;background:#f3f4f6;padding:.1em .32em;border-radius:4px}
pre code{background:none;padding:0}
hr{border:0;border-top:1px solid #e5e7eb;margin:1.8em 0}
a{color:#2563eb}
</style>
</head>
<body>
${body}
</body>
</html>`
}

export async function markdownToHtml(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const markdown = await readFileText(file)
  if (!markdown.trim()) throw new ConvertError('empty')
  const { marked } = await import('marked')
  let body: string
  try {
    body = await marked.parse(markdown, { gfm: true, breaks: false })
  } catch {
    throw new ConvertError('invalid-file')
  }
  onProgress?.(1)
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(
        htmlDocument(safeBase(file instanceof File ? file.name : 'Markdown'), body),
      ),
      'text/html;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : 'Markdown')}.html`,
  }
}
