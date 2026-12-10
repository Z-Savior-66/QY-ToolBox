export interface RgbColor {
  r: number
  g: number
  b: number
}

/** 解析 #rgb / #rrggbb（忽略透明度） */
export function parseHexColor(value: string): RgbColor | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  if (!match) return null
  const hex =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((char) => char + char)
          .join('')
      : match[1]
  const number = Number.parseInt(hex, 16)
  return { r: (number >> 16) & 0xff, g: (number >> 8) & 0xff, b: number & 0xff }
}

export function formatHexColor({ r, g, b }: RgbColor): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

function channelLuminance(value: number): number {
  const channel = value / 255
  return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
}

export function relativeLuminance({ r, g, b }: RgbColor): number {
  return (
    0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
  )
}

export function contrastRatio(foreground: RgbColor, background: RgbColor): number {
  const first = relativeLuminance(foreground)
  const second = relativeLuminance(background)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

export interface ContrastReport {
  ratio: number
  aaNormal: boolean
  aaaNormal: boolean
  aaLarge: boolean
  aaaLarge: boolean
}

export function contrastReport(foreground: RgbColor, background: RgbColor): ContrastReport {
  const ratio = contrastRatio(foreground, background)
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaaNormal: ratio >= 7,
    aaLarge: ratio >= 3,
    aaaLarge: ratio >= 4.5,
  }
}
