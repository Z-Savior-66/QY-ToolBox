/** culori 未内置类型声明，仅声明本项目使用的接口 */
declare module 'culori' {
  export interface CuloriColor {
    mode: string
    alpha?: number
    [key: string]: unknown
  }

  export function parse(color: string): CuloriColor | undefined
  export function formatHex(color: CuloriColor | string): string
  export function formatHex8(color: CuloriColor | string): string
  export function formatRgb(color: CuloriColor | string): string
  export function formatHsl(color: CuloriColor | string): string
}
