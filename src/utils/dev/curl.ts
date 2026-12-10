import { parse as parseShell } from 'shell-quote'

export type CurlTarget = 'fetch' | 'axios' | 'python' | 'go' | 'php'
export type CurlErrorCode = 'invalid' | 'urlMissing' | 'file'

export class CurlError extends Error {
  readonly code: CurlErrorCode

  constructor(code: CurlErrorCode) {
    super(code)
    this.code = code
  }
}

export interface CurlFormField {
  name: string
  value?: string
  file?: string
}

export interface CurlRequest {
  url: string
  method: string
  headers: [string, string][]
  /** 非表单请求体；已按 cURL 语义用 & 连接 */
  body: string
  form: CurlFormField[]
  basic?: { username: string; password: string }
}

const SHORT_VALUE_FLAGS = new Set(['X', 'H', 'd', 'F', 'u', 'b', 'A', 'e', 'm', 'o', 'T', 'x', 'w'])
const VALUE_FLAGS = new Set([
  '-X',
  '--request',
  '-H',
  '--header',
  '-d',
  '--data',
  '--data-raw',
  '--data-binary',
  '--data-ascii',
  '--data-urlencode',
  '--json',
  '-F',
  '--form',
  '-u',
  '--user',
  '-b',
  '--cookie',
  '-c',
  '--cookie-jar',
  '-A',
  '--user-agent',
  '-e',
  '--referer',
  '--url',
  '-o',
  '--output',
  '--connect-timeout',
  '-m',
  '--max-time',
  '--retry',
  '--proxy',
  '-x',
  '--cert',
  '--key',
  '--cacert',
  '--resolve',
  '--interface',
  '--limit-rate',
  '-w',
  '--write-out',
  '-T',
  '--upload-file',
  '--oauth2-bearer',
])
const SKIP_VALUE_FLAGS = new Set([
  '-o',
  '--output',
  '--connect-timeout',
  '-m',
  '--max-time',
  '--retry',
  '--proxy',
  '-x',
  '--cert',
  '--key',
  '--cacert',
  '--resolve',
  '--interface',
  '--limit-rate',
  '-w',
  '--write-out',
  '-c',
  '--cookie-jar',
])

function parseFormField(raw: string): CurlFormField {
  const equals = raw.indexOf('=')
  if (equals <= 0) throw new CurlError('invalid')
  const name = raw.slice(0, equals)
  const remainder = raw.slice(equals + 1)
  if (remainder.startsWith('@') || remainder.startsWith('<')) {
    const file = remainder.slice(1).split(';')[0]
    return { name, file }
  }
  return { name, value: remainder.split(';')[0] }
}

function addHeader(headers: [string, string][], name: string, value: string) {
  const existing = headers.findIndex(([key]) => key.toLowerCase() === name.toLowerCase())
  if (existing >= 0) headers[existing] = [name, value]
  else headers.push([name, value])
}

function hasHeader(headers: [string, string][], name: string): boolean {
  return headers.some(([key]) => key.toLowerCase() === name.toLowerCase())
}

/** 将 cURL 命令解析为可生成代码的请求描述 */
export function parseCurl(command: string): CurlRequest {
  const normalized = command
    .trim()
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^\r?\n/g, ' ')
  if (!normalized) throw new CurlError('invalid')

  let args: string[]
  try {
    args = parseShell(normalized).filter((entry): entry is string => typeof entry === 'string')
  } catch {
    throw new CurlError('invalid')
  }
  if (args.length && /(^|[\\/])curl(\.exe)?$/i.test(args[0])) args = args.slice(1)

  const headers: [string, string][] = []
  const form: CurlFormField[] = []
  const dataParts: string[] = []
  let url = ''
  let method = ''
  let basic: CurlRequest['basic']
  let jsonMode = false
  let getMode = false
  let headMode = false
  let autoUrlencoded = false

  for (let index = 0; index < args.length; index++) {
    let arg = args[index]
    let inline: string | null = null

    if (arg.startsWith('--') && arg.includes('=')) {
      const equals = arg.indexOf('=')
      inline = arg.slice(equals + 1)
      arg = arg.slice(0, equals)
    } else if (arg.startsWith('-') && !arg.startsWith('--') && arg.length > 2) {
      const short = arg.slice(0, 2)
      if (SHORT_VALUE_FLAGS.has(short.slice(1))) {
        inline = arg.slice(2)
        arg = short
      }
    }

    const takeValue = (): string => {
      if (inline !== null) return inline
      const value = args[++index]
      if (value === undefined) throw new CurlError('invalid')
      return value
    }

    if (VALUE_FLAGS.has(arg)) {
      if (SKIP_VALUE_FLAGS.has(arg)) {
        takeValue()
        continue
      }
      switch (arg) {
        case '-X':
        case '--request':
          method = takeValue().toUpperCase()
          break
        case '-H':
        case '--header': {
          const header = takeValue()
          const colon = header.indexOf(':')
          if (colon > 0) {
            addHeader(headers, header.slice(0, colon), header.slice(colon + 1).trim())
          }
          break
        }
        case '-d':
        case '--data':
        case '--data-raw':
        case '--data-ascii':
        case '--data-binary': {
          const value = takeValue()
          if (value.startsWith('@')) throw new CurlError('file')
          autoUrlencoded = true
          dataParts.push(value)
          break
        }
        case '--data-urlencode': {
          const value = takeValue()
          if (value.startsWith('@') || /@/.test(value.split('=')[0])) throw new CurlError('file')
          autoUrlencoded = true
          const equals = value.indexOf('=')
          if (equals >= 0) {
            dataParts.push(
              `${encodeURIComponent(value.slice(0, equals))}=${encodeURIComponent(value.slice(equals + 1))}`,
            )
          } else {
            dataParts.push(encodeURIComponent(value))
          }
          break
        }
        case '--json': {
          const value = takeValue()
          if (value.startsWith('@')) throw new CurlError('file')
          jsonMode = true
          dataParts.push(value)
          break
        }
        case '-F':
        case '--form':
          form.push(parseFormField(takeValue()))
          break
        case '-u':
        case '--user': {
          const value = takeValue()
          const colon = value.indexOf(':')
          basic =
            colon >= 0
              ? { username: value.slice(0, colon), password: value.slice(colon + 1) }
              : { username: value, password: '' }
          break
        }
        case '-b':
        case '--cookie':
          addHeader(headers, 'Cookie', takeValue())
          break
        case '-A':
        case '--user-agent':
          addHeader(headers, 'User-Agent', takeValue())
          break
        case '-e':
        case '--referer':
          addHeader(headers, 'Referer', takeValue())
          break
        case '--oauth2-bearer':
          addHeader(headers, 'Authorization', `Bearer ${takeValue()}`)
          break
        case '--url':
          url = takeValue()
          break
        case '-T':
        case '--upload-file':
          throw new CurlError('file')
        default:
          break
      }
      continue
    }

    if (arg === '-I' || arg === '--head') {
      headMode = true
    } else if (arg === '-G' || arg === '--get') {
      getMode = true
    } else if (arg === '--compressed') {
      if (!hasHeader(headers, 'Accept-Encoding')) {
        addHeader(headers, 'Accept-Encoding', 'gzip, deflate, br')
      }
    } else if (arg.startsWith('-')) {
      // 其余布尔参数（-s、-L、-k 等）不影响请求内容
    } else if (!url) {
      url = arg
    }
  }

  if (!url.trim()) throw new CurlError('urlMissing')
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`

  if (jsonMode) {
    if (!hasHeader(headers, 'Content-Type')) addHeader(headers, 'Content-Type', 'application/json')
    if (!hasHeader(headers, 'Accept')) addHeader(headers, 'Accept', 'application/json')
  } else if (autoUrlencoded && dataParts.length && !hasHeader(headers, 'Content-Type') && !form.length) {
    addHeader(headers, 'Content-Type', 'application/x-www-form-urlencoded')
  }

  let body = form.length ? '' : dataParts.join('&')
  if (getMode && body) {
    url += `${url.includes('?') ? '&' : '?'}${body}`
    body = ''
  }

  const resolvedMethod = method || (headMode ? 'HEAD' : (dataParts.length || form.length) && !getMode ? 'POST' : 'GET')

  return { url, method: resolvedMethod, headers, body, form, basic }
}

function headerValue(request: CurlRequest, name: string): string {
  return request.headers.find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1] ?? ''
}

function isJson(request: CurlRequest): boolean {
  return /json/i.test(headerValue(request, 'content-type'))
}

function parsedJsonBody(request: CurlRequest): unknown | null {
  if (!request.body || !isJson(request)) return null
  try {
    return JSON.parse(request.body) as unknown
  } catch {
    return null
  }
}

function indentJson(request: CurlRequest): string | null {
  const value = parsedJsonBody(request)
  return value === null ? null : JSON.stringify(value, null, 2)
}

/** 让内嵌多行代码的后续行跟随外层缩进（首行由调用处对齐） */
function indentBlock(text: string, prefix: string): string {
  const [first, ...rest] = text.split('\n')
  return [first, ...rest.map((line) => prefix + line)].join('\n')
}

function jsString(value: string): string {
  return JSON.stringify(value)
}

function pyLiteral(value: unknown, depth = 0): string {
  const pad = '    '.repeat(depth + 1)
  const closePad = '    '.repeat(depth)
  if (value === null || value === undefined) return 'None'
  if (typeof value === 'boolean') return value ? 'True' : 'False'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None'
  if (typeof value === 'string') return jsString(value)
  if (Array.isArray(value)) {
    if (!value.length) return '[]'
    return `[\n${value.map((item) => `${pad}${pyLiteral(item, depth + 1)}`).join(',\n')},\n${closePad}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
  if (!entries.length) return '{}'
  return `{\n${entries
    .map(([key, item]) => `${pad}${jsString(key)}: ${pyLiteral(item, depth + 1)}`)
    .join(',\n')},\n${closePad}}`
}

function goString(value: string): string {
  // JSON 的字符串转义同时是合法的 Go 字符串字面量
  return JSON.stringify(value)
}

function phpString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

/** 生成 Basic 认证头；凭据在生成代码时编码为 UTF-8 Base64 */
function basicAuthHeader(basic: NonNullable<CurlRequest['basic']>): string {
  const bytes = new TextEncoder().encode(`${basic.username}:${basic.password}`)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `Basic ${btoa(binary)}`
}

function jsHeaders(
  request: CurlRequest,
  skipContentType = false,
  includeBasic = true,
): string {
  const rows = request.headers
    .filter(([name]) => !(skipContentType && name.toLowerCase() === 'content-type'))
    .map(([name, value]) => `    ${jsString(name)}: ${jsString(value)},`)
  if (
    includeBasic &&
    request.basic &&
    !request.headers.some(([name]) => name.toLowerCase() === 'authorization')
  ) {
    rows.push(`    "Authorization": ${jsString(basicAuthHeader(request.basic))},`)
  }
  return `{\n${rows.join('\n')}\n  }`
}

function fetchFormCode(request: CurlRequest): string {
  const lines: string[] = []
  if (request.form.some((field) => field.file)) {
    lines.push('// fileInput 指向页面中用于选择文件的 input[type=file] 元素')
    lines.push('const fileInput = document.querySelector(\'input[type="file"]\')')
  }
  lines.push('const form = new FormData()')
  for (const field of request.form) {
    lines.push(
      `form.append(${jsString(field.name)}, ${field.file ? `fileInput.files[0]` : jsString(field.value ?? '')})`,
    )
  }
  return lines.join('\n')
}

function generateFetch(request: CurlRequest): string {
  const init: string[] = [`method: ${jsString(request.method)}`]
  if (request.headers.length || request.basic) {
    init.push(`headers: ${jsHeaders(request, Boolean(request.form.length))}`)
  }
  const isForm = request.form.length > 0
  const bodyLines: string[] = []
  if (isForm) {
    bodyLines.push(fetchFormCode(request))
    bodyLines.push('')
    init.push('body: form')
  } else if (request.body) {
    const json = indentJson(request)
    init.push(
      `body: ${json !== null ? `JSON.stringify(${indentBlock(json, '  ')})` : jsString(request.body)}`,
    )
  }
  const prefix = bodyLines.length ? `${bodyLines.join('\n')}\n\n` : ''
  return `${prefix}const response = await fetch(${jsString(request.url)}, {\n  ${init.join(',\n  ')},\n})\n\nif (!response.ok) {\n  throw new Error(\`HTTP \${response.status}\`)\n}\n\nconst text = await response.text()\nconsole.log(text)`
}

function generateAxios(request: CurlRequest): string {
  const lines: string[] = ['import axios from "axios"', '']
  const isForm = request.form.length > 0
  if (isForm) {
    lines.push(fetchFormCode(request), '')
  }
  const config: string[] = [
    `  url: ${jsString(request.url)}`,
    `  method: ${jsString(request.method)}`,
  ]
  if (request.headers.length) {
    config.push(`  headers: ${jsHeaders(request, isForm, false)}`)
  }
  if (isForm) {
    config.push('  data: form')
  } else if (request.body) {
    const json = indentJson(request)
    config.push(`  data: ${json !== null ? indentBlock(json, '  ') : jsString(request.body)}`)
  }
  if (request.basic) {
    config.push(
      `  auth: {\n    username: ${jsString(request.basic.username)},\n    password: ${jsString(request.basic.password)},\n  }`,
    )
  }
  lines.push(`const response = await axios.request({\n${config.join(',\n')},\n})`, '', 'console.log(response.data)')
  return lines.join('\n')
}

function generatePython(request: CurlRequest): string {
  const lines: string[] = ['import requests', '', `url = ${jsString(request.url)}`]
  const headerPairs = request.form.some((field) => field.file)
    ? request.headers.filter(([name]) => name.toLowerCase() !== 'content-type')
    : request.headers
  if (headerPairs.length) {
    const headerLines = headerPairs.map(
      ([name, value]) => `    ${jsString(name)}: ${jsString(value)},`,
    )
    lines.push(`headers = {\n${headerLines.join('\n')}\n}`)
  }
  const args: string[] = [`${jsString(request.method)}`, 'url']
  if (headerPairs.length) args.push('headers=headers')
  if (request.form.length) {
    // requests 仅在传入 files 时使用 multipart；普通字段用 (None, value) 表示
    const entries = request.form.map((field) =>
      field.file
        ? `    ${jsString(field.name)}: open(${jsString(field.file)}, "rb"),`
        : `    ${jsString(field.name)}: (None, ${jsString(field.value ?? '')}),`,
    )
    lines.push(`files = {\n${entries.join('\n')}\n}`)
    args.push('files=files')
  } else if (request.body) {
    const json = parsedJsonBody(request)
    if (json !== null) {
      lines.push(`payload = ${pyLiteral(json)}`)
      args.push('json=payload')
    } else {
      args.push(`data=${jsString(request.body)}`)
    }
  }
  if (request.basic) {
    args.push(
      `auth=(${jsString(request.basic.username)}, ${jsString(request.basic.password)})`,
    )
  }
  lines.push('', `response = requests.request(${args.join(', ')})`, '', 'print(response.text)')
  return lines.join('\n')
}

function generateGo(request: CurlRequest): string {
  const isForm = request.form.length > 0
  const imports = new Set(['fmt', 'io', 'net/http'])
  const bodyLines: string[] = []

  if (isForm) {
    imports.add('bytes')
    imports.add('mime/multipart')
    bodyLines.push('var body bytes.Buffer')
    bodyLines.push('writer := multipart.NewWriter(&body)')
    for (const field of request.form) {
      if (field.file) {
        imports.add('os')
        bodyLines.push(`part, err := writer.CreateFormFile(${goString(field.name)}, ${goString(field.file)})`)
        bodyLines.push('if err != nil {\n\t\tpanic(err)\n\t}')
        bodyLines.push(`file, err := os.Open(${goString(field.file)})`)
        bodyLines.push('if err != nil {\n\t\tpanic(err)\n\t}')
        bodyLines.push('_, err = io.Copy(part, file)')
        bodyLines.push('file.Close()')
        bodyLines.push('if err != nil {\n\t\tpanic(err)\n\t}')
      } else {
        bodyLines.push(`if err := writer.WriteField(${goString(field.name)}, ${goString(field.value ?? '')}); err != nil {\n\t\tpanic(err)\n\t}`)
      }
    }
    bodyLines.push('if err := writer.Close(); err != nil {\n\t\tpanic(err)\n\t}')
  } else if (request.body) {
    imports.add('strings')
    bodyLines.push(`payload := strings.NewReader(${goString(request.body)})`)
  }

  const requestArg = isForm ? '&body' : request.body ? 'payload' : 'nil'
  const lines: string[] = ['package main', '', 'import (']
  for (const item of [...imports].sort()) lines.push(`\t"${item}"`)
  lines.push(')', '', 'func main() {', `\turl := ${goString(request.url)}`)
  if (bodyLines.length) {
    for (const line of bodyLines) lines.push(`\t${line}`)
  }
  lines.push('', `\treq, err := http.NewRequest(${goString(request.method)}, url, ${requestArg})`)
  lines.push('\tif err != nil {\n\t\tpanic(err)\n\t}')
  for (const [name, value] of request.headers) {
    if (isForm && name.toLowerCase() === 'content-type') continue
    lines.push(`\treq.Header.Set(${goString(name)}, ${goString(value)})`)
  }
  if (isForm) lines.push('\treq.Header.Set("Content-Type", writer.FormDataContentType())')
  if (request.basic) {
    lines.push(`\treq.SetBasicAuth(${goString(request.basic.username)}, ${goString(request.basic.password)})`)
  }
  lines.push(
    '',
    '\tres, err := http.DefaultClient.Do(req)',
    '\tif err != nil {\n\t\tpanic(err)\n\t}',
    '\tdefer res.Body.Close()',
    '',
    '\tbody, err := io.ReadAll(res.Body)',
    '\tif err != nil {\n\t\tpanic(err)\n\t}',
    '\tfmt.Println(string(body))',
    '}',
  )
  return lines.join('\n')
}

function generatePhp(request: CurlRequest): string {
  const lines: string[] = ['<?php', '$ch = curl_init();', 'curl_setopt_array($ch, [']
  lines.push(`    CURLOPT_URL => ${phpString(request.url)},`)
  lines.push('    CURLOPT_RETURNTRANSFER => true,')
  lines.push(`    CURLOPT_CUSTOMREQUEST => ${phpString(request.method)},`)
  const headers = request.headers.filter(
    ([name]) => !(request.form.length && name.toLowerCase() === 'content-type'),
  )
  if (headers.length) {
    lines.push('    CURLOPT_HTTPHEADER => [')
    for (const [name, value] of headers) lines.push(`        ${phpString(`${name}: ${value}`)},`)
    lines.push('    ],')
  }
  if (request.form.length) {
    lines.push('    CURLOPT_POSTFIELDS => [')
    for (const field of request.form) {
      const value = field.file
        ? `new CURLFile(${phpString(field.file)})`
        : phpString(field.value ?? '')
      lines.push(`        ${phpString(field.name)} => ${value},`)
    }
    lines.push('    ],')
  } else if (request.body) {
    lines.push(`    CURLOPT_POSTFIELDS => ${phpString(request.body)},`)
  }
  if (request.basic) {
    lines.push(`    CURLOPT_USERPWD => ${phpString(`${request.basic.username}:${request.basic.password}`)},`)
  }
  lines.push(
    ']);',
    '$response = curl_exec($ch);',
    'if ($response === false) {',
    '    echo curl_error($ch);',
    '}',
    'curl_close($ch);',
    'echo $response;',
  )
  return lines.join('\n')
}

export function generateCurlCode(request: CurlRequest, target: CurlTarget): string {
  switch (target) {
    case 'axios':
      return generateAxios(request)
    case 'python':
      return generatePython(request)
    case 'go':
      return generateGo(request)
    case 'php':
      return generatePhp(request)
    default:
      return generateFetch(request)
  }
}
