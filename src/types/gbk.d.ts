declare module 'gbk.js' {
  export function encode(text: string): number[]
  export function decode(bytes: number[] | Uint8Array): string
  export interface GbkUri {
    encodeURI(text: string): string
    decodeURI(text: string): string
    encodeURIComponent(text: string): string
    decodeURIComponent(text: string): string
  }
  export const URI: GbkUri
  const gbk: { encode: typeof encode; decode: typeof decode; URI: GbkUri }
  export default gbk
}
