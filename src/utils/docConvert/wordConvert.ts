/** Word 文档转换：mammoth 解析 DOCX，html-to-docx 生成 Word */
import { getFileExt } from '@/utils/format'
import { normalizeTableHeadings } from './markupConvert'
import {
  ConvertError,
  bytesToBlob,
  readFileText,
  safeBase,
  type ConvertOutput,
  type ProgressFn,
} from './common'

async function readDocxHtml(file: Blob): Promise<string> {
  const ext = file instanceof File ? getFileExt(file.name) : ''
  const buffer = await file.arrayBuffer()
  const head = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))
  if (head[0] === 0xd0 && head[1] === 0xcf) {
    throw new ConvertError(ext === 'doc' ? 'legacy-format' : 'encrypted')
  }
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new ConvertError('invalid-file')
  const mammoth = (await import('mammoth')).default
  try {
    const result = await mammoth.convertToHtml({ arrayBuffer: buffer })
    return result.value
  } catch {
    throw new ConvertError('invalid-file')
  }
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function htmlDocument(title: string, body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(title)}</title>
<style>
body{max-width:820px;margin:40px auto;padding:0 24px;font-family:"Microsoft YaHei","PingFang SC",Arial,sans-serif;font-size:15px;line-height:1.8;color:#1f2937;background:#fff}
h1,h2,h3,h4{line-height:1.4;margin:1.4em 0 .6em}
h1{font-size:28px}h2{font-size:22px}h3{font-size:18px}
p{margin:.7em 0}
img{max-width:100%;height:auto}
table{border-collapse:collapse;margin:1em 0;max-width:100%}
td,th{border:1px solid #d1d5db;padding:6px 10px}
blockquote{margin:1em 0;padding:.4em 1em;border-left:3px solid #d1d5db;color:#4b5563;background:#f9fafb}
pre{background:#f3f4f6;padding:12px 14px;border-radius:8px;overflow:auto}
code{font-family:Consolas,"Courier New",monospace;font-size:.92em}
</style>
</head>
<body>
${body}
</body>
</html>`
}

export async function wordToHtml(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const html = await readDocxHtml(file)
  if (!html.trim()) throw new ConvertError('empty')
  onProgress?.(1)
  return {
    blob: bytesToBlob(
      new TextEncoder().encode(htmlDocument(safeBase(file instanceof File ? file.name : '文档'), html)),
      'text/html;charset=utf-8',
    ),
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}.html`,
  }
}

export async function wordToMarkdown(
  file: Blob,
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const html = await readDocxHtml(file)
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
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}.md`,
  }
}

export async function wordToTxt(file: Blob, onProgress?: ProgressFn): Promise<ConvertOutput> {
  const ext = file instanceof File ? getFileExt(file.name) : ''
  const buffer = await file.arrayBuffer()
  const head = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))
  if (head[0] === 0xd0 && head[1] === 0xcf) {
    throw new ConvertError(ext === 'doc' ? 'legacy-format' : 'encrypted')
  }
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new ConvertError('invalid-file')
  const mammoth = (await import('mammoth')).default
  let text: string
  try {
    const result = await mammoth.extractRawText({ arrayBuffer: buffer })
    text = result.value
  } catch {
    throw new ConvertError('invalid-file')
  }
  text = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!text) throw new ConvertError('no-text')
  onProgress?.(1)
  return {
    blob: bytesToBlob(new TextEncoder().encode(`${text}\n`), 'text/plain;charset=utf-8'),
    fileName: `${safeBase(file instanceof File ? file.name : '文档')}.txt`,
  }
}

export interface HtmlToWordOptions {
  font?: string
  fontSize?: number
}

export async function htmlToWord(
  file: Blob,
  options: HtmlToWordOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const html = await readFileText(file)
  if (!html.trim()) throw new ConvertError('empty')
  const mod = await import('html-to-docx')
  const HTMLtoDOCX = ((mod as unknown as { default?: typeof mod }).default ?? mod) as unknown as (
    html: string,
    header?: string | null,
    options?: Record<string, unknown>,
    footer?: string | null,
  ) => Promise<Blob | ArrayBuffer | Uint8Array>
  let output: Blob | ArrayBuffer | Uint8Array
  try {
    output = await HTMLtoDOCX(html, null, {
      font: options.font ?? 'Microsoft YaHei',
      fontSize: `${options.fontSize ?? 11}pt`,
      table: { row: { cantSplit: false, repeatTableHeader: true } },
    })
  } catch {
    throw new ConvertError('invalid-file')
  }
  const blob =
    output instanceof Blob
      ? output
      : new Blob([output as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
  onProgress?.(1)
  return {
    blob,
    fileName: `${safeBase(file instanceof File ? file.name : '网页')}.docx`,
  }
}

export type WordTargetFormat = 'docx' | 'doc' | 'html'

export interface WordFormatOptions {
  format?: WordTargetFormat
}

/** HTML 兼容格式的 .doc，Word / WPS 可直接打开 */
function htmlCompatibleDoc(title: string, body: string): Blob {
  const html = `<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
@page{size:A4;margin:2.54cm}
body{font-family:"Microsoft YaHei",SimSun,Arial,sans-serif;font-size:11pt;line-height:1.7;color:#111827}
table{border-collapse:collapse}
td,th{border:1px solid #999;padding:4pt 7pt}
img{max-width:100%}
</style>
</head>
<body>${body}</body>
</html>`
  return new Blob([html], { type: 'application/msword;charset=utf-8' })
}

export async function convertWordFormat(
  file: Blob,
  options: WordFormatOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  const format = options.format ?? 'docx'
  const base = safeBase(file instanceof File ? file.name : '文档')
  const html = await readDocxHtml(file)
  if (!html.trim()) throw new ConvertError('empty')
  if (format === 'html') {
    return {
      blob: bytesToBlob(
        new TextEncoder().encode(htmlDocument(base, html)),
        'text/html;charset=utf-8',
      ),
      fileName: `${base}.html`,
    }
  }
  if (format === 'doc') {
    onProgress?.(1)
    return { blob: htmlCompatibleDoc(base, html), fileName: `${base}.doc` }
  }
  const mod = await import('html-to-docx')
  const HTMLtoDOCX = ((mod as unknown as { default?: typeof mod }).default ?? mod) as unknown as (
    html: string,
    header?: string | null,
    options?: Record<string, unknown>,
  ) => Promise<Blob | ArrayBuffer | Uint8Array>
  const output = await HTMLtoDOCX(html, null, {
    font: 'Microsoft YaHei',
    fontSize: '11pt',
    table: { row: { cantSplit: false, repeatTableHeader: true } },
  })
  const blob =
    output instanceof Blob
      ? output
      : new Blob([output as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
  onProgress?.(1)
  return { blob, fileName: `${base}.docx` }
}
