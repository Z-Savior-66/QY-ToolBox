export type CodeTarget = 'typescript' | 'go'

export interface JsonCodeOptions {
  target: CodeTarget
  rootName: string
  /** Go 字段是否添加 omitempty */
  omitempty?: boolean
  /** Go 可选字段是否使用指针 */
  pointer?: boolean
}

interface ObjectField {
  key: string
  type: TypeNode
  optional: boolean
}

type TypeNode =
  | { kind: 'string' }
  | { kind: 'number'; integer: boolean }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'any' }
  | { kind: 'array'; element: TypeNode }
  | { kind: 'object'; fields: Map<string, ObjectField> }
  | { kind: 'union'; types: TypeNode[] }

function infer(value: unknown): TypeNode {
  if (value === null) return { kind: 'null' }
  if (Array.isArray(value)) {
    const element = value.length
      ? value.map(infer).reduce((left, right) => mergeTypes(left, right))
      : ({ kind: 'any' } as TypeNode)
    return { kind: 'array', element }
  }
  switch (typeof value) {
    case 'string':
      return { kind: 'string' }
    case 'number':
      return { kind: 'number', integer: Number.isInteger(value) }
    case 'boolean':
      return { kind: 'boolean' }
    case 'object': {
      const fields = new Map<string, ObjectField>()
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        fields.set(key, { key, type: infer(item), optional: false })
      }
      return { kind: 'object', fields }
    }
    default:
      return { kind: 'any' }
  }
}

function typeKey(node: TypeNode): string {
  switch (node.kind) {
    case 'number':
      return node.integer ? 'int' : 'number'
    case 'array':
      return `array<${typeKey(node.element)}>`
    case 'object':
      return `object<${[...node.fields.values()]
        .map((field) => `${field.key}${field.optional ? '?' : ''}:${typeKey(field.type)}`)
        .sort()
        .join(',')}>`
    case 'union':
      return `union<${node.types.map(typeKey).sort().join('|')}>`
    default:
      return node.kind
  }
}

function mergeTypes(left: TypeNode, right: TypeNode): TypeNode {
  if (left.kind === 'any' || right.kind === 'any') return { kind: 'any' }
  const key = typeKey(left)
  if (key === typeKey(right)) {
    if (left.kind === 'number' && right.kind === 'number') {
      return { kind: 'number', integer: left.integer && right.integer }
    }
    if (left.kind === 'object' && right.kind === 'object') {
      return mergeObjects(left, right)
    }
    if (left.kind === 'array' && right.kind === 'array') {
      return { kind: 'array', element: mergeTypes(left.element, right.element) }
    }
    return left
  }
  if (left.kind === 'array' && right.kind === 'array') {
    return { kind: 'array', element: mergeTypes(left.element, right.element) }
  }
  if (left.kind === 'object' && right.kind === 'object') {
    return mergeObjects(left, right)
  }
  return unionOf(left, right)
}

function mergeObjects(
  left: Extract<TypeNode, { kind: 'object' }>,
  right: Extract<TypeNode, { kind: 'object' }>,
): TypeNode {
  const fields = new Map<string, ObjectField>()
  for (const [key, field] of left.fields) {
    const other = right.fields.get(key)
    if (!other) fields.set(key, { ...field, optional: true })
    else {
      fields.set(key, {
        key,
        type: mergeTypes(field.type, other.type),
        optional: field.optional || other.optional,
      })
    }
  }
  for (const [key, field] of right.fields) {
    if (!left.fields.has(key)) fields.set(key, { ...field, optional: true })
  }
  return { kind: 'object', fields }
}

function unionOf(left: TypeNode, right: TypeNode): TypeNode {
  const members: TypeNode[] = []
  const seen = new Set<string>()
  const add = (node: TypeNode) => {
    if (node.kind === 'union') node.types.forEach(add)
    else {
      const key = typeKey(node)
      if (seen.has(key)) return
      seen.add(key)
      members.push(node)
    }
  }
  add(left)
  add(right)
  if (members.length === 1) return members[0]
  const nonNull = members.filter((item) => item.kind !== 'null')
  if (nonNull.length > 5) return { kind: 'any' }
  return { kind: 'union', types: members }
}

function pascalCase(value: string, fallback = 'Type'): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
  if (!words.length) return fallback
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('')
  return /^[0-9]/.test(name) ? `N${name}` : name
}

function tsKey(key: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key)
}

class TypeRenderer {
  private readonly names = new Map<TypeNode, string>()
  private readonly used = new Set<string>()
  private readonly interfaces: { name: string; node: Extract<TypeNode, { kind: 'object' }> }[] = []

  constructor(private readonly target: CodeTarget) {}

  private allocate(base: string): string {
    let name = base
    let index = 2
    while (this.used.has(name)) {
      name = `${base}${index}`
      index++
    }
    this.used.add(name)
    return name
  }

  register(node: TypeNode, suggested: string): TypeNode {
    if (node.kind === 'object') {
      if (!node.fields.size) return node
      const name = this.allocate(pascalCase(suggested))
      this.names.set(node, name)
      this.interfaces.push({ name, node })
      for (const field of node.fields.values()) {
        if (field.type.kind === 'string' || field.type.kind === 'number') continue
        this.register(field.type, `${pascalCase(suggested)}${pascalCase(field.key, 'Field')}`)
      }
      return node
    }
    if (node.kind === 'array') {
      this.register(node.element, `${pascalCase(suggested)}Item`)
    } else if (node.kind === 'union') {
      node.types.forEach((item, index) =>
        this.register(item, `${pascalCase(suggested)}Variant${index + 1}`),
      )
    }
    return node
  }

  typeOf(node: TypeNode, optional = false): string {
    if (this.target === 'typescript') return this.tsType(node)
    return this.goType(node, optional)
  }

  private tsType(node: TypeNode): string {
    switch (node.kind) {
      case 'string':
        return 'string'
      case 'number':
        return 'number'
      case 'boolean':
        return 'boolean'
      case 'null':
        return 'null'
      case 'any':
        return 'any'
      case 'array':
        return `${this.tsType(node.element)}[]`
      case 'object': {
        if (!node.fields.size) return 'Record<string, any>'
        return this.names.get(node) ?? 'Record<string, any>'
      }
      case 'union':
        return node.types.map((item) => this.tsType(item)).join(' | ')
    }
  }

  private goType(node: TypeNode, optional = false): string {
    const pointer = optional && this.pointerEnabled
    const wrap = (type: string): string => {
      if (!pointer || type.startsWith('*') || type.startsWith('[]') || type === 'any') return type
      return `*${type}`
    }
    switch (node.kind) {
      case 'string':
        return wrap('string')
      case 'number':
        return wrap(node.integer ? 'int' : 'float64')
      case 'boolean':
        return wrap('bool')
      case 'null':
        return 'any'
      case 'any':
        return 'any'
      case 'array':
        return `[]${this.goType(node.element)}`
      case 'object':
        return wrap(this.names.get(node) ?? 'map[string]any')
      case 'union': {
        const nonNull = node.types.filter((item) => item.kind !== 'null')
        if (nonNull.length === 1) return this.goType(nonNull[0], optional)
        if (nonNull.every((item) => item.kind === 'number')) return wrap('float64')
        return 'any'
      }
    }
  }

  pointerEnabled = false
  omitemptyEnabled = false

  renderTypescript(root: TypeNode, rootName: string): string {
    const name = pascalCase(rootName, 'Root')
    this.register(root, name)
    const lines: string[] = []
    if (root.kind === 'object' && root.fields.size) {
      // 根对象已注册为第一个 interface
    } else {
      lines.push(`export type ${name} = ${this.tsType(root)}`)
      lines.push('')
    }
    for (const item of this.interfaces) {
      lines.push(`export interface ${item.name} {`)
      for (const field of item.node.fields.values()) {
        lines.push(
          `  ${tsKey(field.key)}${field.optional ? '?' : ''}: ${this.tsType(field.type)}`,
        )
      }
      lines.push('}')
      lines.push('')
    }
    return lines.join('\n').trim()
  }

  renderGo(root: TypeNode, rootName: string): string {
    const name = pascalCase(rootName, 'Root')
    this.register(root, name)
    const blocks: string[] = []
    if (root.kind === 'object' && root.fields.size) {
      // 根对象在 interfaces 中渲染
    } else {
      blocks.push(`type ${name} = ${this.goType(root)}`)
    }
    for (const item of this.interfaces) {
      blocks.push(this.renderGoStruct(item.name, item.node))
    }
    return blocks.join('\n\n')
  }

  private renderGoStruct(name: string, node: Extract<TypeNode, { kind: 'object' }>): string {
    if (!node.fields.size) return `type ${name} = map[string]any`
    const usedFields = new Set<string>()
    const lines: string[] = [`type ${name} struct {`]
    for (const field of node.fields.values()) {
      let fieldName = pascalCase(field.key, 'Field')
      if (/^[0-9]/.test(fieldName)) fieldName = `F${fieldName}`
      let unique = fieldName
      let index = 2
      while (usedFields.has(unique.toLowerCase())) {
        unique = `${fieldName}${index}`
        index++
      }
      usedFields.add(unique.toLowerCase())
      const tag = field.optional && this.omitemptyEnabled ? `${field.key},omitempty` : field.key
      lines.push(`\t${unique} ${this.goType(field.type, field.optional)} \`json:"${tag}"\``)
    }
    lines.push('}')
    return lines.join('\n')
  }
}

export function generateJsonCode(source: string, options: JsonCodeOptions): string {
  const value = JSON.parse(source)
  const root = infer(value)
  const renderer = new TypeRenderer(options.target)
  renderer.pointerEnabled = Boolean(options.pointer)
  renderer.omitemptyEnabled = Boolean(options.omitempty)
  return options.target === 'typescript'
    ? renderer.renderTypescript(root, options.rootName)
    : renderer.renderGo(root, options.rootName)
}
