import { afterEach, describe, expect, it, vi } from 'vitest'
import { needsRemoteLanguage, OCR_LANGUAGES, resolveOcrLangPath } from '@/utils/office/ocr'

const REMOTE_PATH = 'https://tessdata.projectnaptha.com/4.0.0'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OCR_LANGUAGES', () => {
  it('只把内置语言包标记为本地可用', () => {
    const local = OCR_LANGUAGES.filter((item) => !item.remote).map((item) => item.code)
    expect(local).toEqual(['chi_sim', 'eng'])
    expect(new Set(OCR_LANGUAGES.map((item) => item.code)).size).toBe(OCR_LANGUAGES.length)
  })
})

describe('needsRemoteLanguage', () => {
  it('判断语言组合是否需要远程语言包', () => {
    expect(needsRemoteLanguage([])).toBe(false)
    expect(needsRemoteLanguage(['eng'])).toBe(false)
    expect(needsRemoteLanguage(['chi_sim+eng'])).toBe(false)
    expect(needsRemoteLanguage(['jpn'])).toBe(true)
    expect(needsRemoteLanguage(['eng+chi_tra'])).toBe(true)
  })
})

describe('resolveOcrLangPath', () => {
  it('需要远程语言包时直接返回远程地址', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await resolveOcrLangPath(['jpn'], '/')).toBe(REMOTE_PATH)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('本地语言包都可用时返回本地目录并探测 HEAD', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await resolveOcrLangPath(['chi_sim+eng', 'eng'], '/app/')).toBe('/app/models/tesseract')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledWith('/app/models/tesseract/chi_sim.traineddata.gz', {
      method: 'HEAD',
    })
    expect(fetchMock).toHaveBeenCalledWith('/app/models/tesseract/eng.traineddata.gz', {
      method: 'HEAD',
    })
  })

  it('缺少本地语言包或探测失败时回退远程地址', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({ ok: url.endsWith('eng.traineddata.gz') })),
    )
    expect(await resolveOcrLangPath(['eng', 'chi_sim'], '/')).toBe(REMOTE_PATH)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network')
      }),
    )
    expect(await resolveOcrLangPath(['eng'], '/')).toBe(REMOTE_PATH)
  })

  it('空语言列表回退远程地址', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await resolveOcrLangPath([], '/')).toBe(REMOTE_PATH)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
