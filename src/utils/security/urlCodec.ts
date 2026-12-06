/** URL 百分号编码与解码 */

export type UrlEncodeScope = 'component' | 'uri'

export type UrlCodecError = 'invalid' | null

export interface UrlCodecResult {
  value: string
  error?: UrlCodecError
}

/** 编码 URL 文本；scope 决定是否保留 URL 结构字符 */
export function encodeUrl(value: string, scope: UrlEncodeScope): UrlCodecResult {
  try {
    return { value: scope === 'component' ? encodeURIComponent(value) : encodeURI(value) }
  } catch {
    return { value: '', error: 'invalid' }
  }
}

/** 解码 URL 文本，可选择把加号视为空格 */
export function decodeUrl(value: string, plusAsSpace: boolean): UrlCodecResult {
  const source = plusAsSpace ? value.replace(/\+/g, ' ') : value
  try {
    return { value: decodeURIComponent(source) }
  } catch {
    return { value: '', error: 'invalid' }
  }
}
