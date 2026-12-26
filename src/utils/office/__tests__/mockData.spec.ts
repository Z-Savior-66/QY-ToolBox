import { describe, expect, it } from 'vitest'
import { generateMockData } from '@/utils/office/mockData'

const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
const ID_CHECK_CODES = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2']
const USCC_CHARS = '0123456789ABCDEFGHJKLMNPQRTUWXY'
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28]

function idCardChecksum(body: string): string {
  const sum = [...body].reduce(
    (total, char, index) => total + Number(char) * ID_WEIGHTS[index],
    0,
  )
  return ID_CHECK_CODES[sum % 11]
}

function usccChecksum(body: string): string {
  const sum = [...body].reduce(
    (total, char, index) => total + USCC_CHARS.indexOf(char) * USCC_WEIGHTS[index],
    0,
  )
  return USCC_CHARS[(31 - (sum % 31)) % 31]
}

describe('generateMockData — 数量与结构', () => {
  it('数量限制在 1 到 500 之间', async () => {
    expect(await generateMockData('users', 3)).toHaveLength(3)
    expect(await generateMockData('users', 0)).toHaveLength(1)
    expect(await generateMockData('users', -10)).toHaveLength(1)
    expect(await generateMockData('products', 600)).toHaveLength(500)
    expect(await generateMockData('products', 2.9)).toHaveLength(2)
  })
})

describe('generateMockData — 数据集', () => {
  it('用户数据字段完整且身份证校验码正确', async () => {
    const rows = await generateMockData('users', 10)
    for (const row of rows) {
      expect(Object.keys(row)).toEqual([
        '姓名',
        '性别',
        '手机号',
        '邮箱',
        '身份证号',
        '出生日期',
        '地址',
        '公司',
        '职位',
      ])
      expect(['男', '女']).toContain(row['性别'])
      expect(String(row['手机号'])).toMatch(/^1[3-9]\d{9}$/)
      expect(String(row['邮箱'])).toContain('@')
      expect(String(row['出生日期'])).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      const idCard = String(row['身份证号'])
      expect(idCard).toMatch(/^\d{17}[\dX]$/)
      expect(idCard.slice(-1)).toBe(idCardChecksum(idCard.slice(0, 17)))
      expect(String(row['地址']).length).toBeGreaterThan(6)
      expect(String(row['姓名']).length).toBeGreaterThan(0)
      expect(String(row['公司']).length).toBeGreaterThan(0)
      expect(String(row['职位']).length).toBeGreaterThan(0)
    }
  })

  it('商品数据包含价格、SKU 与库存', async () => {
    const rows = await generateMockData('products', 5)
    for (const row of rows) {
      expect(Object.keys(row)).toEqual(['商品名称', '价格', '类别', 'SKU', '库存'])
      expect(typeof row['价格']).toBe('number')
      expect(Number(row['价格'])).toBeGreaterThanOrEqual(9)
      expect(Number(row['价格'])).toBeLessThanOrEqual(999)
      expect(String(row['SKU'])).toMatch(/^SKU-[A-Z0-9]{8}$/)
      expect(Number.isInteger(row['库存'])).toBe(true)
      expect(Number(row['库存'])).toBeGreaterThanOrEqual(0)
      expect(Number(row['库存'])).toBeLessThanOrEqual(999)
      expect(String(row['商品名称']).length).toBeGreaterThan(0)
      expect(String(row['类别']).length).toBeGreaterThan(0)
    }
  })

  it('公司数据包含统一社会信用代码且校验位正确', async () => {
    const rows = await generateMockData('companies', 5)
    for (const row of rows) {
      expect(Object.keys(row)).toEqual([
        '公司名称',
        '行业',
        '邮箱',
        '电话',
        '地址',
        '统一社会信用代码',
      ])
      expect(String(row['邮箱'])).toContain('@')
      expect(String(row['电话'])).toMatch(/^1[3-9]\d{9}$/)
      const code = String(row['统一社会信用代码'])
      expect(code).toMatch(/^[0-9A-HJ-NPQRTUWXY]{18}$/)
      expect(code.startsWith('91')).toBe(true)
      expect(code.slice(-1)).toBe(usccChecksum(code.slice(0, 17)))
    }
  })

  it('地址数据包含行政区划与六位邮编', async () => {
    const rows = await generateMockData('addresses', 5)
    for (const row of rows) {
      expect(Object.keys(row)).toEqual(['省份', '城市', '区县', '街道地址', '邮政编码'])
      expect(String(row['省份'])).toMatch(/[省市区]$/)
      expect(String(row['区县'])).toMatch(/[区县市]$/)
      expect(String(row['街道地址'])).toMatch(/号$/)
      expect(String(row['邮政编码'])).toMatch(/^\d{6}$/)
    }
  })
})
