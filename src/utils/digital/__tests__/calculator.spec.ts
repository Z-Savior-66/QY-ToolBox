import { describe, expect, it } from 'vitest'
import { CalcError, evaluateExpression, formatCalcValue } from '@/utils/digital/calculator'

function errorCode(expression: string, angle: 'deg' | 'rad' = 'deg'): string | undefined {
  try {
    evaluateExpression(expression, angle)
    return undefined
  } catch (error) {
    return error instanceof CalcError ? error.code : 'unknown'
  }
}

describe('evaluateExpression', () => {
  it('按优先级计算四则运算与括号', () => {
    expect(evaluateExpression('2+3*4')).toBe(14)
    expect(evaluateExpression('(2+3)*4')).toBe(20)
    expect(evaluateExpression('10-4/2')).toBe(8)
    expect(evaluateExpression('2^3^2')).toBe(512)
    expect(evaluateExpression('-3^2')).toBe(-9)
    expect(evaluateExpression('3(4+5)')).toBe(27)
    expect(evaluateExpression('2π')).toBeCloseTo(Math.PI * 2)
  })

  it('支持阶乘、百分号与常量', () => {
    expect(evaluateExpression('5!')).toBe(120)
    expect(evaluateExpression('50%')).toBe(0.5)
    expect(evaluateExpression('ln(e)')).toBe(1)
    expect(evaluateExpression('0.1+0.2')).toBeCloseTo(0.3)
  })

  it('三角函数按角度单位换算', () => {
    expect(evaluateExpression('sin(30)')).toBeCloseTo(0.5)
    expect(evaluateExpression('cos(60)')).toBeCloseTo(0.5)
    expect(evaluateExpression('asin(1)', 'deg')).toBeCloseTo(90)
    expect(evaluateExpression('sin(pi/2)', 'rad')).toBeCloseTo(1)
  })

  it('支持常用数学函数', () => {
    expect(evaluateExpression('sqrt(9)')).toBe(3)
    expect(evaluateExpression('abs(-3)')).toBe(3)
    expect(evaluateExpression('log(100)')).toBe(2)
    expect(evaluateExpression('log2(8)')).toBe(3)
    expect(evaluateExpression('mod(7,3)')).toBe(1)
    expect(evaluateExpression('pow(2,10)')).toBe(1024)
    expect(evaluateExpression('max(1,5,3)')).toBe(5)
    expect(evaluateExpression('min(4,2,8)')).toBe(2)
    expect(evaluateExpression('round(2.5)')).toBe(3)
    expect(evaluateExpression('floor(2.9)')).toBe(2)
    expect(evaluateExpression('ceil(2.1)')).toBe(3)
  })

  it('兼容全角与数学符号写法的输入', () => {
    expect(evaluateExpression('6×7')).toBe(42)
    expect(evaluateExpression('8÷2')).toBe(4)
    expect(evaluateExpression('（1+2）×3')).toBe(9)
  })

  it('非法表达式与除零抛出带错误码的 CalcError', () => {
    expect(errorCode('')).toBe('invalid')
    expect(errorCode('2+')).toBe('invalid')
    expect(errorCode('(2')).toBe('invalid')
    expect(errorCode('2)')).toBe('invalid')
    expect(errorCode('abc')).toBe('invalid')
    expect(errorCode('foo(1)')).toBe('invalid')
    expect(errorCode('sin()')).toBe('invalid')
    expect(errorCode('(-1)!')).toBe('invalid')
    expect(errorCode('5.5!')).toBe('invalid')
    expect(errorCode('1e308*10')).toBe('invalid')
    expect(errorCode('1/0')).toBe('divideByZero')
    expect(errorCode('mod(5,0)')).toBe('divideByZero')
  })
})

describe('formatCalcValue', () => {
  it('格式化整数、小数与极小极大值', () => {
    expect(formatCalcValue(14)).toBe('14')
    expect(formatCalcValue(-0)).toBe('0')
    expect(formatCalcValue(0.1 + 0.2)).toBe('0.3')
    expect(formatCalcValue(1 / 3)).toBe('0.333333333333')
    expect(formatCalcValue(1e15)).toBe('1e+15')
    expect(formatCalcValue(10 ** 20)).toBe('1e+20')
    expect(formatCalcValue(1e-9)).toBe('1e-9')
    expect(formatCalcValue(Number.POSITIVE_INFINITY)).toBe('∞')
  })
})
