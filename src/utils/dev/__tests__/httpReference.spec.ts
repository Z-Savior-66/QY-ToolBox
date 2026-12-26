import { describe, expect, it } from 'vitest'
import {
  HTTP_METHODS,
  HTTP_STATUSES,
  loadMimeTypes,
} from '@/utils/dev/httpReference'

describe('HTTP_STATUSES', () => {
  it('状态码按升序排列且不重复', () => {
    expect(HTTP_STATUSES.length).toBeGreaterThan(50)
    const codes = HTTP_STATUSES.map((item) => item.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (let index = 1; index < codes.length; index += 1) {
      expect(codes[index]).toBeGreaterThan(codes[index - 1])
    }
  })

  it('每条状态码包含完整的中英文说明', () => {
    for (const status of HTTP_STATUSES) {
      expect(status.name.length).toBeGreaterThan(0)
      expect(status.zh.length).toBeGreaterThan(0)
      expect(status.en.length).toBeGreaterThan(0)
      expect(status.code).toBeGreaterThanOrEqual(100)
      expect(status.code).toBeLessThan(600)
    }
  })

  it('包含常见状态码', () => {
    const byCode = new Map(HTTP_STATUSES.map((item) => [item.code, item]))
    expect(byCode.get(200)).toMatchObject({ name: 'OK' })
    expect(byCode.get(301)).toMatchObject({ name: 'Moved Permanently' })
    expect(byCode.get(404)).toMatchObject({ name: 'Not Found' })
    expect(byCode.get(418)).toMatchObject({ name: "I'm a Teapot" })
    expect(byCode.get(451)).toMatchObject({ name: 'Unavailable For Legal Reasons' })
    expect(byCode.get(511)).toMatchObject({ name: 'Network Authentication Required' })
  })
})

describe('HTTP_METHODS', () => {
  it('方法名称唯一并正确标记安全与幂等属性', () => {
    const names = HTTP_METHODS.map((item) => item.name)
    expect(new Set(names).size).toBe(names.length)
    const byName = new Map(HTTP_METHODS.map((item) => [item.name, item]))
    for (const name of ['GET', 'HEAD', 'OPTIONS', 'TRACE']) {
      expect(byName.get(name)).toMatchObject({ safe: true, idempotent: true })
    }
    expect(byName.get('POST')).toMatchObject({ safe: false, idempotent: false })
    expect(byName.get('PATCH')).toMatchObject({ safe: false, idempotent: false })
    expect(byName.get('CONNECT')).toMatchObject({ safe: false, idempotent: false })
    expect(byName.get('PUT')).toMatchObject({ safe: false, idempotent: true })
    expect(byName.get('DELETE')).toMatchObject({ safe: false, idempotent: true })
  })

  it('每条方法包含中英文说明', () => {
    for (const method of HTTP_METHODS) {
      expect(method.zh.length).toBeGreaterThan(0)
      expect(method.en.length).toBeGreaterThan(0)
    }
  })
})

describe('loadMimeTypes', () => {
  it('加载并按类型名排序的 MIME 映射，且结果有缓存', async () => {
    const list = await loadMimeTypes()
    expect(list.length).toBeGreaterThan(500)
    expect(list).toEqual([...list].sort((left, right) => left.type.localeCompare(right.type)))
    for (const item of list) {
      expect(item.type.length).toBeGreaterThan(0)
      expect(item.extensions.length).toBeGreaterThan(0)
    }
    const json = list.find((item) => item.type === 'application/json')
    expect(json?.extensions).toContain('json')
    expect(await loadMimeTypes()).toBe(list)
  })
})
