import { describe, expect, it } from 'vitest'
import {
  CurlError,
  generateCurlCode,
  parseCurl,
  type CurlRequest,
} from '@/utils/dev/curl'

function curlErrorCode(command: string): string | undefined {
  try {
    parseCurl(command)
    return undefined
  } catch (error) {
    return error instanceof CurlError ? error.code : 'unknown'
  }
}

describe('parseCurl — 基础请求', () => {
  it('解析简单 GET 命令并忽略 curl 前缀', () => {
    expect(parseCurl('curl https://example.com')).toEqual({
      url: 'https://example.com',
      method: 'GET',
      headers: [],
      body: '',
      form: [],
    })
  })

  it('自动补全协议并支持多行续行', () => {
    expect(parseCurl('curl example.com/api').url).toBe('http://example.com/api')
    const request = parseCurl(
      "curl -X POST \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"a\":1}' \\\n  https://example.com/api",
    )
    expect(request.method).toBe('POST')
    expect(request.url).toBe('https://example.com/api')
    expect(request.body).toBe('{"a":1}')
  })

  it('解析方法、请求头、JSON 体与 Basic 认证', () => {
    const request = parseCurl(
      `curl -X POST 'https://api.example.com/users?a=1' -H 'Content-Type: application/json' -H 'X-Test: 1' -d '{"name":"清砚","age":18}' -u 'user:p@ss'`,
    )
    expect(request).toEqual({
      url: 'https://api.example.com/users?a=1',
      method: 'POST',
      headers: [
        ['Content-Type', 'application/json'],
        ['X-Test', '1'],
      ],
      body: '{"name":"清砚","age":18}',
      form: [],
      basic: { username: 'user', password: 'p@ss' },
    })
  })

  it('支持紧贴短参数与自动推断方法', () => {
    expect(
      parseCurl(
        `curl -XPOST -H'Content-Type: application/json' -d '{"a":1}' example.com/api`,
      ),
    ).toMatchObject({
      url: 'http://example.com/api',
      method: 'POST',
      headers: [['Content-Type', 'application/json']],
      body: '{"a":1}',
    })
    expect(parseCurl(`curl -d 'a=1' -d 'b=2' https://example.com`)).toMatchObject({
      method: 'POST',
      body: 'a=1&b=2',
      headers: [['Content-Type', 'application/x-www-form-urlencoded']],
    })
    expect(parseCurl(`curl -I https://example.com`).method).toBe('HEAD')
  })

  it('解析 --url、--json、--data-urlencode 与 -G 查询参数', () => {
    expect(
      parseCurl(`curl --json '{"a":1}' https://example.com`),
    ).toMatchObject({
      method: 'POST',
      headers: [
        ['Content-Type', 'application/json'],
        ['Accept', 'application/json'],
      ],
      body: '{"a":1}',
    })
    expect(
      parseCurl(
        `curl --data-urlencode 'q=hello world' --data-urlencode 'raw' https://example.com`,
      ).body,
    ).toBe('q=hello%20world&raw')
    expect(
      parseCurl(`curl -G -d 'a=1' -d 'b=2' 'https://example.com/path?x=0'`),
    ).toMatchObject({
      url: 'https://example.com/path?x=0&a=1&b=2',
      method: 'GET',
      body: '',
    })
  })

  it('解析表单、Cookie、UA、Referer、Bearer 与压缩头', () => {
    const form = parseCurl(
      `curl -F 'name=value' -F 'file=@photo.png;type=image/png' https://example.com/upload`,
    )
    expect(form.method).toBe('POST')
    expect(form.form).toEqual([
      { name: 'name', value: 'value' },
      { name: 'file', file: 'photo.png' },
    ])
    const headers = parseCurl(
      `curl -A 'Agent' -e 'https://ref' -b 'a=1' --oauth2-bearer tok --compressed https://example.com`,
    )
    expect(headers.headers).toEqual([
      ['User-Agent', 'Agent'],
      ['Referer', 'https://ref'],
      ['Cookie', 'a=1'],
      ['Authorization', 'Bearer tok'],
      ['Accept-Encoding', 'gzip, deflate, br'],
    ])
  })

  it('跳过无关参数并解析无密码的用户名', () => {
    expect(
      parseCurl(`curl -X POST --url https://example.com --max-time 5 --retry 3 -s -k`),
    ).toMatchObject({ url: 'https://example.com', method: 'POST' })
    expect(parseCurl(`curl -u user https://example.com`).basic).toEqual({
      username: 'user',
      password: '',
    })
  })
})

describe('parseCurl — 错误处理', () => {
  it('空命令与缺失参数值返回 invalid', () => {
    expect(curlErrorCode('   ')).toBe('invalid')
    expect(curlErrorCode('curl')).toBe('urlMissing')
    expect(curlErrorCode('curl -X')).toBe('invalid')
    expect(curlErrorCode('curl -H')).toBe('invalid')
    expect(curlErrorCode('curl -X POST')).toBe('urlMissing')
  })

  it('引用本地文件时返回 file 错误', () => {
    expect(curlErrorCode('curl -d @file.txt https://example.com')).toBe('file')
    expect(curlErrorCode('curl --data-urlencode name@file.txt https://example.com')).toBe('file')
    expect(curlErrorCode(`curl --json @body.json https://example.com`)).toBe('file')
    expect(curlErrorCode('curl -T file.txt https://example.com')).toBe('file')
  })
})

describe('generateCurlCode', () => {
  const request = parseCurl(
    `curl -X POST 'https://api.example.com/users?a=1' -H 'Content-Type: application/json' -H 'X-Test: 1' -d '{"name":"清砚","age":18}' -u 'user:p@ss'`,
  )

  it('生成 fetch 代码', () => {
    const code = generateCurlCode(request, 'fetch')
    expect(code).toContain('const response = await fetch("https://api.example.com/users?a=1", {')
    expect(code).toContain('method: "POST"')
    expect(code).toContain('"X-Test": "1"')
    expect(code).toContain('"Authorization": "Basic dXNlcjpwQHNz"')
    expect(code).toContain('body: JSON.stringify({')
    expect(code).toContain('"name": "清砚"')
    expect(code).toContain('if (!response.ok)')
  })

  it('生成 axios 代码', () => {
    const code = generateCurlCode(request, 'axios')
    expect(code).toContain('import axios from "axios"')
    expect(code).toContain('url: "https://api.example.com/users?a=1"')
    expect(code).toContain('method: "POST"')
    expect(code).toContain('data: {')
    expect(code).toContain('username: "user"')
    expect(code).toContain('password: "p@ss"')
  })

  it('生成 Python 代码', () => {
    const code = generateCurlCode(request, 'python')
    expect(code).toContain('import requests')
    expect(code).toContain('payload = {')
    expect(code).toContain('json=payload')
    expect(code).toContain('auth=("user", "p@ss")')
    expect(code).toContain('print(response.text)')
  })

  it('生成 Go 代码', () => {
    const code = generateCurlCode(request, 'go')
    expect(code).toContain('package main')
    expect(code).toContain('"net/http"')
    expect(code).toContain('"strings"')
    expect(code).toContain('strings.NewReader(')
    expect(code).toContain('req.SetBasicAuth("user", "p@ss")')
    expect(code).toContain('req.Header.Set("X-Test", "1")')
  })

  it('生成 PHP 代码', () => {
    const code = generateCurlCode(request, 'php')
    expect(code).toContain('<?php')
    expect(code).toContain("CURLOPT_CUSTOMREQUEST => 'POST'")
    expect(code).toContain("CURLOPT_USERPWD => 'user:p@ss'")
    expect(code).toContain("CURLOPT_POSTFIELDS => '{\"name\":\"清砚\",\"age\":18}'")
  })

  it('表单请求在各目标中生成文件上传代码', () => {
    const form = parseCurl(
      `curl -F 'name=value' -F 'file=@photo.png' https://example.com/upload`,
    )
    expect(generateCurlCode(form, 'fetch')).toContain('const form = new FormData()')
    expect(generateCurlCode(form, 'fetch')).toContain('form.append("file", fileInput.files[0])')
    expect(generateCurlCode(form, 'axios')).toContain('data: form')
    expect(generateCurlCode(form, 'python')).toContain('open("photo.png", "rb")')
    expect(generateCurlCode(form, 'go')).toContain('writer.CreateFormFile("file", "photo.png")')
    expect(generateCurlCode(form, 'php')).toContain("new CURLFile('photo.png')")
  })

  it('普通表单体与无请求体的请求生成对应代码', () => {
    const plain: CurlRequest = {
      url: 'https://example.com',
      method: 'POST',
      headers: [],
      body: 'a=1&b=2',
      form: [],
    }
    expect(generateCurlCode(plain, 'fetch')).toContain('body: "a=1&b=2"')
    expect(generateCurlCode(plain, 'axios')).toContain('data: "a=1&b=2"')
    expect(generateCurlCode(plain, 'python')).toContain('data="a=1&b=2"')

    const get: CurlRequest = {
      url: 'https://example.com',
      method: 'GET',
      headers: [],
      body: '',
      form: [],
    }
    const fetchCode = generateCurlCode(get, 'fetch')
    expect(fetchCode).toContain('method: "GET"')
    expect(fetchCode).not.toContain('body:')
    expect(generateCurlCode(get, 'python')).toContain('requests.request("GET", url)')
  })
})
