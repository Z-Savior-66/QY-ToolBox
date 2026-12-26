/** Mermaid 图表：内置模板、按需加载渲染与 SVG / PNG 导出辅助 */
import type { MermaidConfig } from 'mermaid'

export type MermaidTheme = 'light' | 'dark'
export type MermaidTemplateId = 'flowchart' | 'sequence' | 'class' | 'state' | 'gantt' | 'mindmap'
export type MermaidLocale = 'zh' | 'en'

export const MERMAID_TEMPLATE_IDS: readonly MermaidTemplateId[] = [
  'flowchart',
  'sequence',
  'class',
  'state',
  'gantt',
  'mindmap',
]

export const MERMAID_PNG_SCALES = [1, 2, 3, 4] as const

/** 导出背景与 Mermaid 默认 / 深色主题的画布底色一致 */
export const MERMAID_EXPORT_BACKGROUND: Record<MermaidTheme, string> = {
  light: '#ffffff',
  dark: '#13141f',
}

export const MERMAID_FONT_FAMILY =
  "'Archivo Variable', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"

/** 单个导出边长的上限，避免超出浏览器画布限制 */
export const MERMAID_MAX_EXPORT_SIDE = 12000

const MERMAID_TEMPLATES: Record<MermaidLocale, Record<MermaidTemplateId, string>> = {
  zh: {
    flowchart: `flowchart TD
  A([开始]) --> B[输入数据]
  B --> C{校验是否通过?}
  C -- 是 --> D[保存结果]
  C -- 否 --> E[提示错误并返回]
  E --> B
  D --> F([结束])`,
    sequence: `sequenceDiagram
  autonumber
  participant U as 用户
  participant W as 前端页面
  participant S as 服务端
  U->>W: 输入账号与密码
  W->>S: 提交登录请求
  S-->>W: 返回访问令牌
  W-->>U: 跳转到首页`,
    class: `classDiagram
  class Shape {
    <<abstract>>
    +String name
    +area() double
  }
  class Circle {
    +double radius
    +area() double
  }
  class Rectangle {
    +double width
    +double height
    +area() double
  }
  class Drawing {
    +List~Shape~ shapes
    +add(Shape shape) void
    +totalArea() double
  }
  Shape <|-- Circle
  Shape <|-- Rectangle
  Drawing o-- Shape`,
    state: `stateDiagram-v2
  [*] --> 待支付
  待支付 --> 已支付: 付款成功
  待支付 --> 已取消: 超时或取消
  已支付 --> 已发货: 商家发货
  已支付 --> 已退款: 申请退款
  已发货 --> 已完成: 确认收货
  已取消 --> [*]
  已退款 --> [*]
  已完成 --> [*]`,
    gantt: `gantt
  title 项目开发计划
  dateFormat YYYY-MM-DD
  axisFormat %m/%d
  section 需求与设计
  需求调研 :a1, 2026-01-05, 5d
  原型设计 :a2, after a1, 4d
  section 开发
  接口开发 :b1, after a2, 8d
  前端开发 :b2, after a2, 8d
  联调测试 :b3, after b1, 5d
  section 上线
  上线部署 :c1, after b3, 2d`,
    mindmap: `mindmap
  root((知识库))
    产品
      需求文档
      竞品分析
    技术
      架构设计
      接口文档
    运营
      用户反馈
      数据报表`,
  },
  en: {
    flowchart: `flowchart TD
  A([Start]) --> B[Enter data]
  B --> C{Is it valid?}
  C -- Yes --> D[Save result]
  C -- No --> E[Show error and retry]
  E --> B
  D --> F([Done])`,
    sequence: `sequenceDiagram
  autonumber
  participant U as User
  participant W as Web app
  participant S as Server
  U->>W: Enter credentials
  W->>S: Submit login request
  S-->>W: Return access token
  W-->>U: Redirect to home`,
    class: `classDiagram
  class User {
    +String id
    +String email
    +login() bool
  }
  class Order {
    +String id
    +Date createdAt
    +total() double
  }
  class OrderItem {
    +int quantity
    +subtotal() double
  }
  class Product {
    +String name
    +double price
  }
  User "1" --> "*" Order : places
  Order "1" *-- "*" OrderItem : contains
  OrderItem "*" --> "1" Product : refers to`,
    state: `stateDiagram-v2
  [*] --> Pending
  Pending --> Paid: Payment succeeded
  Pending --> Cancelled: Timeout or cancelled
  Paid --> Shipped: Merchant shipped
  Paid --> Refunded: Refund requested
  Shipped --> Completed: Delivery confirmed
  Cancelled --> [*]
  Refunded --> [*]
  Completed --> [*]`,
    gantt: `gantt
  title Project plan
  dateFormat YYYY-MM-DD
  axisFormat %m/%d
  section Design
  Research :a1, 2026-01-05, 5d
  Prototype :a2, after a1, 4d
  section Development
  API :b1, after a2, 8d
  Frontend :b2, after a2, 8d
  Integration test :b3, after b1, 5d
  section Release
  Deployment :c1, after b3, 2d`,
    mindmap: `mindmap
  root((Knowledge Base))
    Product
      Requirements
      Competitor analysis
    Engineering
      Architecture
      API docs
    Operations
      User feedback
      Dashboards`,
  },
}

export function getMermaidTemplate(locale: MermaidLocale, id: MermaidTemplateId): string {
  return MERMAID_TEMPLATES[locale][id]
}

export function getMermaidTemplates(
  locale: MermaidLocale,
): { id: MermaidTemplateId; code: string }[] {
  return MERMAID_TEMPLATE_IDS.map((id) => ({ id, code: MERMAID_TEMPLATES[locale][id] }))
}

/** 按深浅主题生成 Mermaid 配置；默认与深色主题均采用 indigo 色系，与应用配色一致 */
export function buildMermaidConfig(theme: MermaidTheme): MermaidConfig {
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme: theme === 'dark' ? 'dark' : 'default',
    fontFamily: MERMAID_FONT_FAMILY,
  }
}

type MermaidApi = (typeof import('mermaid'))['default']

let mermaidLoader: Promise<MermaidApi> | null = null

/** 按需加载 mermaid（体积较大，不进入首屏包） */
function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidLoader) {
    mermaidLoader = import('mermaid')
      .then((module) => {
        const mermaid = module.default
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })
        return mermaid
      })
      .catch((error: unknown) => {
        mermaidLoader = null
        throw error
      })
  }
  return mermaidLoader
}

export interface MermaidRenderResult {
  svg: string
  width: number
  height: number
  diagramType: string
}

/** 渲染 Mermaid 源码；每次调用使用唯一 id，避免同页多个 SVG 的 id 冲突 */
export async function renderMermaidDiagram(
  code: string,
  theme: MermaidTheme,
  id: string,
): Promise<MermaidRenderResult> {
  const mermaid = await loadMermaid()
  const result = await mermaid.render(id, code, { config: buildMermaidConfig(theme) })
  return {
    svg: result.svg,
    width: result.width,
    height: result.height,
    diagramType: result.diagramType,
  }
}

export interface MermaidErrorDescription {
  code?: string
  message: string
  line?: number
  column?: number
}

/** 从 MermaidError 或任意异常中提取可展示的错误信息 */
export function describeMermaidError(error: unknown): MermaidErrorDescription {
  if (error && typeof error === 'object') {
    const candidate = error as {
      code?: unknown
      message?: unknown
      line?: unknown
      column?: unknown
    }
    const message =
      typeof candidate.message === 'string' && candidate.message.trim()
        ? candidate.message.trim()
        : String(error)
    return {
      code: typeof candidate.code === 'string' ? candidate.code : undefined,
      message,
      line: typeof candidate.line === 'number' ? candidate.line : undefined,
      column: typeof candidate.column === 'number' ? candidate.column : undefined,
    }
  }
  return { message: String(error) }
}

function findRootOpenTag(svg: string): { start: number; end: number; tag: string } | null {
  const trimmedStart = svg.length - svg.trimStart().length
  const match = /^<svg\b[^>]*>/i.exec(svg.slice(trimmedStart))
  if (!match) return null
  return { start: trimmedStart, end: trimmedStart + match[0].length, tag: match[0] }
}

function readAttribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
  return match ? (match[1] ?? match[2] ?? '') : null
}

function writeAttribute(tag: string, name: string, value: string): string {
  const pattern = new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`, 'i')
  if (pattern.test(tag)) return tag.replace(pattern, `$1"${value}"`)
  return tag.replace(/\s*\/?>$/, (closing) => ` ${name}="${value}"${closing}`)
}

interface SvgViewBox {
  x: number
  y: number
  width: number
  height: number
}

function parseViewBox(tag: string): SvgViewBox | null {
  const viewBox = readAttribute(tag, 'viewBox')
  if (!viewBox) return null
  const parts = viewBox.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || !parts.every(Number.isFinite) || parts[2] <= 0 || parts[3] <= 0) {
    return null
  }
  return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] }
}

function escapeXmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export interface ExportSvgOptions {
  /** 导出尺寸（像素）；PNG 高清导出时传入放大后的尺寸 */
  width?: number
  height?: number
  /** 背景色；传入时在 SVG 最底层插入背景矩形 */
  background?: string
}

/** 生成用于导出的独立 SVG：补全 xmlns、显式尺寸并可选铺底背景 */
export function buildExportSvg(svg: string, options: ExportSvgOptions = {}): string {
  const root = findRootOpenTag(svg)
  if (!root) return svg.trim()
  let tag = root.tag
  if (!readAttribute(tag, 'xmlns')) tag = writeAttribute(tag, 'xmlns', 'http://www.w3.org/2000/svg')
  if (options.width && options.width > 0) {
    tag = writeAttribute(tag, 'width', String(Math.round(options.width)))
  }
  if (options.height && options.height > 0) {
    tag = writeAttribute(tag, 'height', String(Math.round(options.height)))
  }
  // 移除 max-width，避免导出尺寸被内联样式限制
  tag = tag.replace(/\sstyle=(?:"([^"]*)"|'([^']*)')/i, (_full, doubleQuoted?: string, singleQuoted?: string) => {
    const css = (doubleQuoted ?? singleQuoted ?? '')
      .replace(/max-width\s*:[^;]*;?/gi, '')
      .replace(/^;+|;+$/g, '')
    return css ? ` style="${css}"` : ''
  })
  if (options.background) {
    // 有 viewBox 时按画布坐标铺底，兼容非零或负起点，避免百分比矩形偏移漏底
    const viewBox = parseViewBox(root.tag)
    const geometry = viewBox
      ? `x="${viewBox.x}" y="${viewBox.y}" width="${viewBox.width}" height="${viewBox.height}"`
      : 'width="100%" height="100%"'
    const rect = `<rect ${geometry} fill="${escapeXmlAttribute(options.background)}"/>`
    tag = `${tag}${rect}`
  }
  return svg.slice(0, root.start) + tag + svg.slice(root.end)
}

export interface MermaidExportSize {
  width: number
  height: number
  scale: number
  clamped: boolean
}

/** 计算导出像素尺寸；超过上限时等比缩小并标记 clamped */
export function computeExportSize(
  width: number,
  height: number,
  scale: number,
  maxSide = MERMAID_MAX_EXPORT_SIDE,
): MermaidExportSize {
  const baseWidth = Math.max(1, Math.round(width))
  const baseHeight = Math.max(1, Math.round(height))
  const requested = Number.isFinite(scale) && scale > 0 ? scale : 1
  const rawWidth = baseWidth * requested
  const rawHeight = baseHeight * requested
  const longest = Math.max(rawWidth, rawHeight)
  if (maxSide > 0 && longest > maxSide) {
    const ratio = maxSide / longest
    return {
      width: Math.max(1, Math.floor(rawWidth * ratio)),
      height: Math.max(1, Math.floor(rawHeight * ratio)),
      scale: requested * ratio,
      clamped: true,
    }
  }
  return {
    width: Math.max(1, Math.round(rawWidth)),
    height: Math.max(1, Math.round(rawHeight)),
    scale: requested,
    clamped: false,
  }
}
