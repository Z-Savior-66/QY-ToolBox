import { describe, expect, it } from 'vitest'
import {
  generatePassword,
  passwordCharsets,
  passwordEntropy,
  passwordStrength,
  type PasswordOptions,
} from '@/utils/office/password'

const noOptions: PasswordOptions = {
  length: 12,
  upper: false,
  lower: false,
  digits: false,
  symbols: false,
  excludeSimilar: false,
  requireEach: false,
}

describe('passwordCharsets', () => {
  it('按开关返回选中的字符集', () => {
    expect(passwordCharsets(noOptions)).toEqual([])
    expect(passwordCharsets({ ...noOptions, upper: true, lower: true })).toEqual([
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      'abcdefghijklmnopqrstuvwxyz',
    ])
    const sets = passwordCharsets({ ...noOptions, symbols: true })
    expect(sets).toHaveLength(1)
    expect(sets[0]).toContain('!')
    expect(sets[0]).toContain('?')
  })

  it('excludeSimilar 过滤易混淆字符', () => {
    expect(
      passwordCharsets({
        ...noOptions,
        upper: true,
        lower: true,
        digits: true,
        excludeSimilar: true,
      }),
    ).toEqual(['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789'])
  })
})

describe('generatePassword', () => {
  it('未选择字符集时返回空字符串', () => {
    expect(generatePassword(noOptions)).toBe('')
  })

  it('长度受 1 到 128 限制并四舍五入', () => {
    const options = { ...noOptions, lower: true }
    expect(generatePassword({ ...options, length: 0 })).toHaveLength(1)
    expect(generatePassword({ ...options, length: -5 })).toHaveLength(1)
    expect(generatePassword({ ...options, length: 200 })).toHaveLength(128)
    expect(generatePassword({ ...options, length: 5.6 })).toHaveLength(6)
  })

  it('生成结果只包含所选字符集', () => {
    const options: PasswordOptions = {
      ...noOptions,
      length: 64,
      digits: true,
      symbols: true,
      excludeSimilar: true,
    }
    const allowed = passwordCharsets(options).join('')
    for (let round = 0; round < 20; round += 1) {
      const password = generatePassword(options)
      expect(password).toHaveLength(64)
      for (const char of password) {
        expect(allowed).toContain(char)
        expect('0O1lI').not.toContain(char)
      }
    }
  })

  it('requireEach 在长度足够时保证每个字符集至少出现一次', () => {
    const options: PasswordOptions = {
      ...noOptions,
      length: 8,
      upper: true,
      lower: true,
      digits: true,
      symbols: true,
      requireEach: true,
    }
    const sets = passwordCharsets(options)
    for (let round = 0; round < 20; round += 1) {
      const password = generatePassword(options)
      expect(password).toHaveLength(8)
      for (const set of sets) {
        expect([...password].some((char) => set.includes(char))).toBe(true)
      }
    }
  })
})

describe('passwordEntropy / passwordStrength', () => {
  it('未选择字符集时熵为 0', () => {
    expect(passwordEntropy(noOptions)).toBe(0)
  })

  it('按字符池大小与长度估算熵值', () => {
    expect(passwordEntropy({ ...noOptions, lower: true, length: 8 })).toBe(38)
    expect(passwordEntropy({ ...noOptions, digits: true, length: 6 })).toBe(20)
    expect(passwordEntropy({ ...noOptions, lower: true, length: 1000 })).toBe(602)
    expect(passwordEntropy({ ...noOptions, lower: true, length: 0 })).toBe(5)
  })

  it('按阈值划分密码强度', () => {
    expect(passwordStrength(0)).toBe('weak')
    expect(passwordStrength(39)).toBe('weak')
    expect(passwordStrength(40)).toBe('fair')
    expect(passwordStrength(59)).toBe('fair')
    expect(passwordStrength(60)).toBe('strong')
    expect(passwordStrength(89)).toBe('strong')
    expect(passwordStrength(90)).toBe('veryStrong')
  })
})
