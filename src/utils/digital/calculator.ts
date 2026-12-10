export type CalcErrorCode = 'invalid' | 'divideByZero'
export type AngleUnit = 'deg' | 'rad'

export class CalcError extends Error {
  readonly code: CalcErrorCode

  constructor(code: CalcErrorCode) {
    super(code)
    this.code = code
  }
}

type Operator = '+' | '-' | '*' | '/' | '^' | '!' | '%' | ','

type Token =
  | { type: 'number'; value: number }
  | { type: 'name'; value: string }
  | { type: 'op'; value: Operator }
  | { type: 'lparen' }
  | { type: 'rparen' }

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
}

const FACTORIAL_LIMIT = 170

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9'
}

function isLetter(char: string): boolean {
  return /[A-Za-zπ]/.test(char)
}

function tokenize(source: string): Token[] {
  const input = source
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .replace(/\s+/g, '')
  const tokens: Token[] = []
  let index = 0
  while (index < input.length) {
    const char = input[index]
    if (isDigit(char) || char === '.') {
      let end = index
      let seenDot = false
      while (end < input.length) {
        const next = input[end]
        if (isDigit(next)) {
          end++
        } else if (next === '.' && !seenDot) {
          seenDot = true
          end++
        } else {
          break
        }
      }
      if (end < input.length && input[end] === 'e' && isDigit(input[end + 1] ?? '')) {
        end += 2
        if (input[end] === '+' || input[end] === '-') end++
        while (end < input.length && isDigit(input[end])) end++
      }
      const value = Number(input.slice(index, end))
      if (!Number.isFinite(value)) throw new CalcError('invalid')
      tokens.push({ type: 'number', value })
      index = end
      continue
    }
    if (isLetter(char)) {
      let end = index + 1
      while (end < input.length && /[A-Za-z0-9π]/.test(input[end])) end++
      tokens.push({ type: 'name', value: input.slice(index, end).toLowerCase() })
      index = end
      continue
    }
    if (char === '(') tokens.push({ type: 'lparen' })
    else if (char === ')') tokens.push({ type: 'rparen' })
    else if ('+-*/^!%,'.includes(char)) tokens.push({ type: 'op', value: char as Operator })
    else throw new CalcError('invalid')
    index++
  }
  return tokens
}

function factorial(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > FACTORIAL_LIMIT) {
    throw new CalcError('invalid')
  }
  let result = 1
  for (let index = 2; index <= value; index++) result *= index
  return result
}

class Parser {
  private position = 0

  constructor(
    private readonly tokens: Token[],
    private readonly angle: AngleUnit,
  ) {}

  parse(): number {
    const value = this.parseExpression()
    if (this.position < this.tokens.length) throw new CalcError('invalid')
    if (!Number.isFinite(value)) throw new CalcError('invalid')
    return value
  }

  private peek(): Token | undefined {
    return this.tokens[this.position]
  }

  private matchOp(operator: string): boolean {
    const token = this.peek()
    if (token?.type === 'op' && token.value === operator) {
      this.position++
      return true
    }
    return false
  }

  private parseExpression(): number {
    let value = this.parseTerm()
    for (;;) {
      if (this.matchOp('+')) value += this.parseTerm()
      else if (this.matchOp('-')) value -= this.parseTerm()
      else return value
    }
  }

  private startsPrimary(): boolean {
    const token = this.peek()
    return token?.type === 'number' || token?.type === 'name' || token?.type === 'lparen'
  }

  private parseTerm(): number {
    let value = this.parseUnary()
    for (;;) {
      if (this.matchOp('*')) value *= this.parseUnary()
      else if (this.matchOp('/')) {
        const divisor = this.parseUnary()
        if (divisor === 0) throw new CalcError('divideByZero')
        value /= divisor
      } else if (this.startsPrimary()) {
        // 隐式乘法：2π、3(4+5)
        value *= this.parseUnary()
      } else {
        return value
      }
    }
  }

  private parseUnary(): number {
    if (this.matchOp('+')) return this.parseUnary()
    if (this.matchOp('-')) return -this.parseUnary()
    return this.parsePower()
  }

  private parsePower(): number {
    const base = this.parsePostfix()
    if (this.matchOp('^')) return Math.pow(base, this.parseUnary())
    return base
  }

  private parsePostfix(): number {
    let value = this.parsePrimary()
    for (;;) {
      if (this.matchOp('!')) value = factorial(value)
      else if (this.matchOp('%')) value /= 100
      else return value
    }
  }

  private parsePrimary(): number {
    const token = this.peek()
    if (!token) throw new CalcError('invalid')
    if (token.type === 'number') {
      this.position++
      return token.value
    }
    if (token.type === 'lparen') {
      this.position++
      const value = this.parseExpression()
      if (this.peek()?.type !== 'rparen') throw new CalcError('invalid')
      this.position++
      return value
    }
    if (token.type === 'name') {
      this.position++
      const name = token.value
      if (name in CONSTANTS) return CONSTANTS[name]
      return this.callFunction(name)
    }
    throw new CalcError('invalid')
  }

  private toRadians(value: number): number {
    return this.angle === 'deg' ? (value * Math.PI) / 180 : value
  }

  private fromRadians(value: number): number {
    return this.angle === 'deg' ? (value * 180) / Math.PI : value
  }

  private callFunction(name: string): number {
    if (this.peek()?.type !== 'lparen') throw new CalcError('invalid')
    this.position++
    const args: number[] = []
    if (this.peek()?.type !== 'rparen') {
      args.push(this.parseExpression())
      while (this.matchOp(',')) args.push(this.parseExpression())
    }
    if (this.peek()?.type !== 'rparen') throw new CalcError('invalid')
    this.position++
    switch (name) {
      case 'sin':
        return Math.sin(this.toRadians(args[0]))
      case 'cos':
        return Math.cos(this.toRadians(args[0]))
      case 'tan':
        return Math.tan(this.toRadians(args[0]))
      case 'asin':
        return this.fromRadians(Math.asin(args[0]))
      case 'acos':
        return this.fromRadians(Math.acos(args[0]))
      case 'atan':
        return this.fromRadians(Math.atan(args[0]))
      case 'ln':
        return Math.log(args[0])
      case 'log':
        return Math.log10(args[0])
      case 'log2':
        return Math.log2(args[0])
      case 'sqrt':
        return Math.sqrt(args[0])
      case 'abs':
        return Math.abs(args[0])
      case 'exp':
        return Math.exp(args[0])
      case 'floor':
        return Math.floor(args[0])
      case 'ceil':
        return Math.ceil(args[0])
      case 'round':
        return Math.round(args[0])
      case 'min':
        return Math.min(...args)
      case 'max':
        return Math.max(...args)
      case 'mod':
        if (args[1] === 0) throw new CalcError('divideByZero')
        return args[0] % args[1]
      case 'pow':
        return Math.pow(args[0], args[1])
      default:
        throw new CalcError('invalid')
    }
  }
}

export function evaluateExpression(expression: string, angle: AngleUnit = 'deg'): number {
  const trimmed = expression.trim()
  if (!trimmed) throw new CalcError('invalid')
  return new Parser(tokenize(trimmed), angle).parse()
}

export function formatCalcValue(value: number): string {
  if (!Number.isFinite(value)) return '∞'
  if (Object.is(value, -0)) return '0'
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value)
  const rounded = Number.parseFloat(value.toPrecision(12))
  const abs = Math.abs(rounded)
  if ((abs !== 0 && abs < 1e-9) || abs >= 1e15) {
    return rounded.toExponential(8).replace(/(\.\d*?)0+e/, '$1e').replace(/\.e/, 'e')
  }
  return String(rounded)
}
