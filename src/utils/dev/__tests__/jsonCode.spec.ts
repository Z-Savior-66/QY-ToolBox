import { describe, expect, it } from 'vitest'
import { generateJsonCode } from '@/utils/dev/jsonCode'

const sample =
  '{"name":"test","age":18,"active":true,"tags":["a"],"user_info":{"id":1,"score":1.5},"items":[{"id":1,"note":"x"},{"id":2}]}'

describe('generateJsonCode — TypeScript', () => {
  it('生成嵌套接口、数组与可选字段', () => {
    expect(generateJsonCode(sample, { target: 'typescript', rootName: 'demo-data' })).toBe(
      `export interface DemoData {
  name: string
  age: number
  active: boolean
  tags: string[]
  user_info: DemoDataUserInfo
  items: DemoDataItemsItem[]
}

export interface DemoDataUserInfo {
  id: number
  score: number
}

export interface DemoDataItemsItem {
  id: number
  note?: string
}`,
    )
  })

  it('合并数组元素的字段并标记缺失字段为可选', () => {
    const source =
      '{"items":[{"id":1,"name":"a"},{"id":2,"extra":true}],"empty":{},"list":[]}'
    expect(generateJsonCode(source, { target: 'typescript', rootName: 'root' })).toBe(
      `export interface Root {
  items: RootItemsItem[]
  empty: Record<string, any>
  list: any[]
}

export interface RootItemsItem {
  id: number
  name?: string
  extra?: boolean
}`,
    )
  })

  it('根值为基础类型或数组时输出类型别名', () => {
    expect(generateJsonCode('[1,2,3]', { target: 'typescript', rootName: 'root' })).toBe(
      'export type Root = number[]',
    )
    expect(generateJsonCode('"hello"', { target: 'typescript', rootName: 'root' })).toBe(
      'export type Root = string',
    )
    expect(generateJsonCode('123', { target: 'typescript', rootName: 'root' })).toBe(
      'export type Root = number',
    )
  })

  it('转义非法标识符键名并生成多类型联合', () => {
    const source =
      '{"first-name":"a","9lives":1,"nested":{"some_key":1.5,"deep":{"x":null}}}'
    expect(generateJsonCode(source, { target: 'typescript', rootName: 'root' }))
      .toBe(`export interface Root {
  "first-name": string
  "9lives": number
  nested: RootNested
}

export interface RootNested {
  some_key: number
  deep: RootNestedDeep
}

export interface RootNestedDeep {
  x: null
}`)
    expect(
      generateJsonCode('[{"value":"x"},{"value":1}]', {
        target: 'typescript',
        rootName: 'root',
      }),
    ).toBe(
      `export type Root = RootItem[]

export interface RootItem {
  value: string | number
}`,
    )
  })
})

describe('generateJsonCode — Go', () => {
  it('生成结构体、JSON 标签与基础类型映射', () => {
    expect(
      generateJsonCode(sample, {
        target: 'go',
        rootName: 'demo-data',
        omitempty: true,
        pointer: true,
      }),
    ).toBe(
      `type DemoData struct {
\tName string \`json:"name"\`
\tAge int \`json:"age"\`
\tActive bool \`json:"active"\`
\tTags []string \`json:"tags"\`
\tUserInfo DemoDataUserInfo \`json:"user_info"\`
\tItems []DemoDataItemsItem \`json:"items"\`
}

type DemoDataUserInfo struct {
\tId int \`json:"id"\`
\tScore float64 \`json:"score"\`
}

type DemoDataItemsItem struct {
\tId int \`json:"id"\`
\tNote *string \`json:"note,omitempty"\`
}`,
    )
  })

  it('关闭 omitempty 与 pointer 时不添加标签选项与指针', () => {
    expect(
      generateJsonCode('[{"id":1,"note":"x"},{"id":2}]', {
        target: 'go',
        rootName: 'root',
      }),
    ).toBe(
      `type Root = []RootItem

type RootItem struct {
\tId int \`json:"id"\`
\tNote string \`json:"note"\`
}`,
    )
  })

  it('处理字段名冲突、数字开头与特殊键名', () => {
    expect(generateJsonCode('{"foo_bar":1,"fooBar":"x"}', { target: 'go', rootName: 'root' }))
      .toBe(`type Root struct {
\tFooBar int \`json:"foo_bar"\`
\tFooBar2 string \`json:"fooBar"\`
}`)
    expect(
      generateJsonCode('{"first-name":"a","9lives":1,"nested":{"some_key":1.5,"deep":{"x":null}}}', {
        target: 'go',
        rootName: 'root',
      }),
    ).toBe(
      `type Root struct {
\tFirstName string \`json:"first-name"\`
\tN9lives int \`json:"9lives"\`
\tNested RootNested \`json:"nested"\`
}

type RootNested struct {
\tSomeKey float64 \`json:"some_key"\`
\tDeep RootNestedDeep \`json:"deep"\`
}

type RootNestedDeep struct {
\tX any \`json:"x"\`
}`,
    )
  })

  it('根值为基础类型或数组时输出类型别名', () => {
    expect(generateJsonCode('[1,2,3]', { target: 'go', rootName: 'root' })).toBe(
      'type Root = []int',
    )
    expect(generateJsonCode('123', { target: 'go', rootName: 'root' })).toBe('type Root = int')
  })
})

describe('generateJsonCode — 非法输入', () => {
  it('JSON 无法解析时抛出错误', () => {
    expect(() => generateJsonCode('{', { target: 'typescript', rootName: 'root' })).toThrow()
    expect(() => generateJsonCode('', { target: 'go', rootName: 'root' })).toThrow()
  })
})
