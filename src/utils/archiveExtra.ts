/** 独立 GZip 压缩与 TAR 归档：GZip 基于 fflate，TAR 按 USTAR / PAX 规范读写 */
import { gunzip, gzip } from 'fflate'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const BLOCK = 512
const MAX_TAR_ENTRIES = 5000

export interface TarInputFile {
  name: string
  data: Uint8Array
}

export interface TarEntry {
  name: string
  data: Uint8Array
}

export function isGzip(data: Uint8Array): boolean {
  return data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b
}

export function gzipBytes(data: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    gzip(data, { level: 9 }, (error, output) => (error ? reject(error) : resolve(output)))
  })
}

export function gunzipBytes(data: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    gunzip(data, (error, output) => (error ? reject(error) : resolve(output)))
  })
}

/** 去除绝对路径与向上跳转，避免解包时写出目标目录 */
export function sanitizeTarPath(path: string): string {
  const segments = path.replace(/\\/g, '/').split('/')
  const clean: string[] = []
  for (const segment of segments) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      clean.pop()
      continue
    }
    clean.push(segment)
  }
  return clean.join('/')
}

function writeString(target: Uint8Array, offset: number, length: number, value: string): void {
  target.set(encoder.encode(value).subarray(0, length), offset)
}

function writeOctal(target: Uint8Array, offset: number, length: number, value: number): void {
  const text = Math.max(0, Math.floor(value))
    .toString(8)
    .padStart(length - 1, '0')
    .slice(0, length - 1)
  target.set(encoder.encode(text), offset)
  target[offset + length - 1] = 0
}

function splitUstarName(name: string): { name: string; prefix: string } | null {
  const bytes = encoder.encode(name)
  if (bytes.length <= 100) return { name, prefix: '' }
  const start = Math.max(0, bytes.length - 101)
  const end = Math.min(155, bytes.length - 1)
  for (let index = start; index <= end; index += 1) {
    if (bytes[index] === 0x2f) {
      return {
        name: decoder.decode(bytes.subarray(index + 1)),
        prefix: decoder.decode(bytes.subarray(0, index)),
      }
    }
  }
  return null
}

function paxRecord(key: string, value: string): Uint8Array {
  const entry = ` ${key}=${value}\n`
  const entryLength = encoder.encode(entry).length
  let length = entryLength + 1
  while (String(length).length + entryLength !== length) {
    length = String(length).length + entryLength
  }
  return encoder.encode(`${length}${entry}`)
}

function createHeader(options: {
  name: string
  size: number
  mtime: number
  type: '0' | 'x'
}): Uint8Array {
  const header = new Uint8Array(BLOCK)
  const split = splitUstarName(options.name)
  if (split) {
    writeString(header, 0, 100, split.name)
    writeString(header, 345, 155, split.prefix)
  } else {
    writeString(header, 0, 100, `long-name-${options.mtime}`)
  }
  writeOctal(header, 100, 8, 0o644)
  writeOctal(header, 108, 8, 0)
  writeOctal(header, 116, 8, 0)
  writeOctal(header, 124, 12, options.size)
  writeOctal(header, 136, 12, options.mtime)
  header[156] = options.type.charCodeAt(0)
  writeString(header, 257, 6, 'ustar\0')
  writeString(header, 263, 2, '00')
  header.fill(0x20, 148, 156)
  let checksum = 0
  for (const byte of header) checksum += byte
  writeString(header, 148, 6, checksum.toString(8).padStart(6, '0'))
  header[154] = 0
  header[155] = 0x20
  return header
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const output = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}

/** 生成 USTAR 归档；超长路径自动写入 PAX 扩展头 */
export function createTar(
  files: TarInputFile[],
  mtime = Math.floor(Date.now() / 1000),
): Uint8Array {
  const chunks: Uint8Array[] = []
  for (const file of files) {
    const name = sanitizeTarPath(file.name)
    if (!name) continue
    if (!splitUstarName(name)) {
      const pax = paxRecord('path', name)
      chunks.push(createHeader({ name: 'PaxHeader', size: pax.length, mtime, type: 'x' }))
      chunks.push(pax)
      const paxPadding = (BLOCK - (pax.length % BLOCK)) % BLOCK
      if (paxPadding) chunks.push(new Uint8Array(paxPadding))
    }
    chunks.push(createHeader({ name, size: file.data.length, mtime, type: '0' }))
    chunks.push(file.data)
    const padding = (BLOCK - (file.data.length % BLOCK)) % BLOCK
    if (padding) chunks.push(new Uint8Array(padding))
  }
  chunks.push(new Uint8Array(BLOCK * 2))
  return concatChunks(chunks)
}

function readString(bytes: Uint8Array, offset: number, length: number): string {
  const slice = bytes.subarray(offset, offset + length)
  const end = slice.indexOf(0)
  return decoder.decode(end === -1 ? slice : slice.subarray(0, end)).trim()
}

function readCString(bytes: Uint8Array): string {
  const end = bytes.indexOf(0)
  return decoder.decode(end === -1 ? bytes : bytes.subarray(0, end))
}

function readNumber(bytes: Uint8Array, offset: number, length: number): number {
  const slice = bytes.subarray(offset, offset + length)
  if (slice[0] & 0x80) {
    let value = BigInt(slice[0] & 0x7f)
    for (let index = 1; index < slice.length; index += 1) {
      value = (value << 8n) | BigInt(slice[index])
    }
    return Number(value)
  }
  const text = readString(bytes, offset, length).replace(/\s+/g, '')
  if (!text) return 0
  const value = Number.parseInt(text, 8)
  return Number.isFinite(value) && value > 0 ? value : 0
}

function isZeroBlock(bytes: Uint8Array, offset: number): boolean {
  for (let index = offset; index < offset + BLOCK; index += 1) {
    if (bytes[index] !== 0) return false
  }
  return true
}

function parsePax(data: Uint8Array): Record<string, string> {
  const result: Record<string, string> = {}
  let offset = 0
  while (offset < data.length) {
    let space = offset
    while (space < data.length && data[space] !== 0x20) space += 1
    if (space >= data.length) break
    const length = Number.parseInt(decoder.decode(data.subarray(offset, space)), 10)
    if (!Number.isFinite(length) || length <= 0 || offset + length > data.length) break
    const record = decoder.decode(data.subarray(space + 1, offset + length - 1))
    const equals = record.indexOf('=')
    if (equals > 0) result[record.slice(0, equals)] = record.slice(equals + 1)
    offset += length
  }
  return result
}

/** 解析 TAR 归档，忽略目录与链接，仅返回普通文件 */
export function readTar(data: Uint8Array): TarEntry[] {
  const entries: TarEntry[] = []
  let offset = 0
  let pendingPath: string | null = null
  let pendingSize: number | null = null
  let pendingLongName: string | null = null

  while (offset + BLOCK <= data.length && entries.length < MAX_TAR_ENTRIES) {
    if (isZeroBlock(data, offset)) break
    const typeByte = data[offset + 156]
    const headerSize = readNumber(data, offset + 124, 12)
    const dataStart = offset + BLOCK

    if (typeByte === 0x78 || typeByte === 0x67) {
      const end = Math.min(data.length, dataStart + headerSize)
      const pax = parsePax(data.subarray(dataStart, end))
      if (typeByte === 0x78) {
        if (pax.path) pendingPath = pax.path
        if (pax.size) {
          const size = Number.parseInt(pax.size, 10)
          if (Number.isFinite(size) && size >= 0) pendingSize = size
        }
      }
      offset = dataStart + Math.ceil(headerSize / BLOCK) * BLOCK
      continue
    }

    if (typeByte === 0x4c) {
      const end = Math.min(data.length, dataStart + headerSize)
      pendingLongName = readCString(data.subarray(dataStart, end))
      offset = dataStart + Math.ceil(headerSize / BLOCK) * BLOCK
      continue
    }

    if (typeByte === 0x30 || typeByte === 0 || typeByte === 0x37) {
      const name = readString(data, offset, 100)
      const prefix = readString(data, offset + 345, 155)
      const fullName = pendingPath ?? pendingLongName ?? (prefix ? `${prefix}/${name}` : name)
      const size = pendingSize ?? headerSize
      const end = Math.min(data.length, dataStart + size)
      const safeName = sanitizeTarPath(fullName)
      if (safeName) entries.push({ name: safeName, data: data.slice(dataStart, end) })
      pendingPath = null
      pendingSize = null
      pendingLongName = null
      offset = dataStart + Math.ceil(size / BLOCK) * BLOCK
      continue
    }

    pendingPath = null
    pendingSize = null
    pendingLongName = null
    offset = dataStart + Math.ceil(headerSize / BLOCK) * BLOCK
  }
  return entries
}

/** 通过 ustar 标识粗判是否为 TAR 数据 */
export function looksLikeTar(data: Uint8Array): boolean {
  return data.length >= BLOCK && readString(data, 257, 5) === 'ustar'
}
