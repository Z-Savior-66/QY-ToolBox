import { describe, expect, it } from 'vitest'
import {
  BARCODE_FORMATS,
  buildQrText,
  parseInvoiceQr,
  parseQrContent,
  type QrPayload,
} from '@/utils/office/qr'

const emptyPayload: QrPayload = {
  type: 'text',
  text: '',
  wifi: { ssid: '', password: '', security: 'WPA', hidden: false },
  vcard: { name: '', phone: '', email: '', org: '', title: '' },
}

describe('buildQrText', () => {
  it('纯文本原样返回', () => {
    expect(buildQrText({ ...emptyPayload, text: 'hello 清砚' })).toBe('hello 清砚')
  })

  it('生成 WiFi 配置并转义特殊字符', () => {
    const payload: QrPayload = {
      ...emptyPayload,
      type: 'wifi',
      wifi: { ssid: 'My;Wifi', password: 'p\\a"ss', security: 'WPA', hidden: true },
    }
    expect(buildQrText(payload)).toBe('WIFI:T:WPA;S:My\\;Wifi;P:p\\\\a\\"ss;H:true;;')
    expect(
      buildQrText({
        ...emptyPayload,
        type: 'wifi',
        wifi: { ssid: 'Guest', password: '', security: 'nopass', hidden: false },
      }),
    ).toBe('WIFI:T:nopass;S:Guest;P:;H:false;;')
  })

  it('生成 vCard 并省略空的可选字段', () => {
    expect(
      buildQrText({
        ...emptyPayload,
        type: 'vcard',
        vcard: { name: '张三', phone: '13800000000', email: 'a@b.c', org: '清砚', title: '工程师' },
      }),
    ).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:张三',
        'N:张三;;;;',
        'ORG:清砚',
        'TITLE:工程师',
        'TEL;TYPE=CELL:13800000000',
        'EMAIL:a@b.c',
        'END:VCARD',
      ].join('\n'),
    )
    expect(
      buildQrText({
        ...emptyPayload,
        type: 'vcard',
        vcard: { name: '李四', phone: '', email: '', org: '', title: '' },
      }),
    ).toBe(['BEGIN:VCARD', 'VERSION:3.0', 'FN:李四', 'N:李四;;;;', 'END:VCARD'].join('\n'))
  })
})

describe('parseQrContent', () => {
  it('解析 URL 与普通文本', () => {
    expect(parseQrContent('  https://example.com/a?b=1  ')).toEqual({
      type: 'url',
      text: 'https://example.com/a?b=1',
    })
    expect(parseQrContent('hello')).toEqual({ type: 'text', text: 'hello' })
  })

  it('解析 WiFi 内容并还原转义字符', () => {
    const raw = buildQrText({
      ...emptyPayload,
      type: 'wifi',
      wifi: { ssid: 'My;Wifi', password: 'p\\a"ss', security: 'WPA', hidden: true },
    })
    expect(parseQrContent(raw)).toEqual({
      type: 'wifi',
      text: raw,
      wifi: { ssid: 'My;Wifi', security: 'WPA', password: 'p\\a"ss' },
    })
    expect(parseQrContent('WIFI:T:WEP;S:Office;;').wifi).toEqual({
      ssid: 'Office',
      security: 'WEP',
      password: '',
    })
  })

  it('解析 vCard 中的姓名、电话与邮箱', () => {
    const raw = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:张三',
      'N:张三;;;;',
      'TEL;TYPE=CELL:13800000000',
      'EMAIL:a@b.c',
      'END:VCARD',
    ].join('\n')
    expect(parseQrContent(raw)).toEqual({
      type: 'vcard',
      text: raw,
      vcard: { name: '张三', phone: '13800000000', email: 'a@b.c' },
    })
    expect(parseQrContent('BEGIN:VCARD\nN:李四\nEND:VCARD').vcard).toEqual({
      name: '李四',
      phone: '',
      email: '',
    })
  })
})

describe('parseInvoiceQr', () => {
  it('解析增值税发票固定 8 段字段', () => {
    const raw = '01,04,1100221130,12345678,100.00,20240115,12345678901234567890,abc'
    expect(parseInvoiceQr(raw)).toEqual({
      raw,
      type: '04',
      code: '1100221130',
      number: '12345678',
      amount: '100.00',
      date: '2024-01-15',
      checkCode: '567890',
    })
  })

  it('兼容发票代码与校验码留空的数电票', () => {
    const raw = '01,04,,24312000000123456789,100.00,20240115,,abc'
    expect(parseInvoiceQr(raw)).toEqual({
      raw,
      type: '04',
      number: '24312000000123456789',
      amount: '100.00',
      date: '2024-01-15',
    })
  })

  it('解析 URL 参数形式的发票信息', () => {
    const raw = 'https://x.com/p?invoiceNo=123&date=2024-01-15&amount=50'
    expect(parseInvoiceQr(raw)).toEqual({
      raw,
      number: '123',
      date: '2024-01-15',
      amount: '50',
    })
    expect(parseInvoiceQr('https://x.com/p?fpdm=1100&kprq=20240115&je=10')).toEqual({
      raw: 'https://x.com/p?fpdm=1100&kprq=20240115&je=10',
      number: '1100',
      date: '20240115',
      amount: '10',
    })
  })

  it('非发票内容或缺少有效字段时返回 null', () => {
    expect(parseInvoiceQr('hello')).toBeNull()
    expect(parseInvoiceQr('12,34,abc')).toBeNull()
    expect(parseInvoiceQr('01,04,,,,,')).toBeNull()
    expect(parseInvoiceQr('https://x.com/p?a=1')).toBeNull()
  })
})

describe('BARCODE_FORMATS', () => {
  it('格式值唯一且都包含提示文案键', () => {
    const values = BARCODE_FORMATS.map((item) => item.value)
    expect(new Set(values).size).toBe(values.length)
    expect(values).toContain('CODE128')
    expect(values).toContain('EAN13')
    for (const item of BARCODE_FORMATS) {
      expect(item.label.length).toBeGreaterThan(0)
      expect(item.hintKey.startsWith('office.barcode.hint.')).toBe(true)
    }
  })
})
