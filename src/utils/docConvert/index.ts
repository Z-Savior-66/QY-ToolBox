/** 文档转换统一入口：按功能 key 分派到具体转换器 */
import { CONVERT_FEATURE_MAP } from '@/utils/convertFeatures'
import { normalizeConvertError, type ConvertOutput, type ProgressFn } from './common'
import {
  convertPdfFormat,
  pdfToExcel,
  pdfToImages,
  pdfToMarkdown,
  pdfToPpt,
  pdfToText,
  pdfToWord,
} from './pdfConvert'
import { ocrToWord } from './ocrToWord'
import { excelToPdf, pptToPdf, wordToPdf } from './officeToPdf'
import {
  convertExcelFormat,
  csvToExcel,
  excelToCsv,
  excelToHtml,
  excelToJson,
  excelToMarkdown,
  excelToTxt,
  jsonToExcel,
  type ExcelTargetFormat,
} from './dataConvert'
import {
  convertWordFormat,
  htmlToWord,
  wordToHtml,
  wordToMarkdown,
  wordToTxt,
  type WordTargetFormat,
} from './wordConvert'
import { htmlToMarkdown, markdownToHtml } from './markupConvert'
import { imageToExcel, imageToPdf } from './imageConvert'

export interface ConvertOptions {
  range?: string
  dpi?: number
  imageFormat?: 'png' | 'jpeg'
  pdfVersion?: string
  linearize?: boolean
  quality?: 'standard' | 'high'
  pdfPageSize?: 'a4' | 'letter' | 'auto'
  pageMargin?: number
  orientation?: 'auto' | 'portrait' | 'landscape'
  headerRows?: number
  gridlines?: boolean
  mergeSheets?: boolean
  excelFormat?: ExcelTargetFormat
  wordFormat?: WordTargetFormat
  htmlFontSize?: number
  ocrLanguage?: 'chi_sim+eng' | 'chi_sim' | 'eng'
  ocrLayout?: 'table' | 'text'
}

function single(files: File[]): File {
  const file = files[0]
  if (!file) throw new Error('请选择文件')
  return file
}

export async function runConvert(
  feature: string,
  files: File[],
  options: ConvertOptions = {},
  onProgress?: ProgressFn,
): Promise<ConvertOutput> {
  if (!CONVERT_FEATURE_MAP.has(feature)) throw new Error('未知的转换功能')
  try {
    switch (feature) {
      case 'pdfToWord':
        return await pdfToWord(single(files), onProgress)
      case 'pdfToExcel':
        return await pdfToExcel(single(files), { mergeSheets: options.mergeSheets }, onProgress)
      case 'pdfToPpt':
        return await pdfToPpt(single(files), { quality: options.quality }, onProgress)
      case 'pdfToText':
        return await pdfToText(single(files), onProgress)
      case 'pdfToMarkdown':
        return await pdfToMarkdown(single(files), onProgress)
      case 'ocrToWord':
        return await ocrToWord(files, { language: options.ocrLanguage }, onProgress)
      case 'pdfToImage':
        return await pdfToImages(
          single(files),
          { format: options.imageFormat, dpi: options.dpi, range: options.range },
          onProgress,
        )
      case 'pdfFormatConvert':
        return await convertPdfFormat(single(files), {
          version: options.pdfVersion,
          linearize: options.linearize,
        })
      case 'wordToPdf':
        return await wordToPdf(single(files), { quality: options.quality }, onProgress)
      case 'pptToPdf':
        return await pptToPdf(single(files), { quality: options.quality }, onProgress)
      case 'excelToPdf':
        return await excelToPdf(
          single(files),
          {
            pageSize: options.pdfPageSize === 'auto' ? 'a4' : options.pdfPageSize,
            orientation: options.orientation,
            headerRows: options.headerRows,
            gridlines: options.gridlines,
            quality: options.quality,
          },
          onProgress,
        )
      case 'jsonToExcel':
        return await jsonToExcel(single(files), onProgress)
      case 'csvToExcel':
        return await csvToExcel(single(files), onProgress)
      case 'excelToJson':
        return await excelToJson(single(files), onProgress)
      case 'excelToCsv':
        return await excelToCsv(single(files), onProgress)
      case 'excelToHtml':
        return await excelToHtml(single(files), onProgress)
      case 'excelToTxt':
        return await excelToTxt(single(files), onProgress)
      case 'excelToMarkdown':
        return await excelToMarkdown(single(files), onProgress)
      case 'excelFormatConvert':
        return await convertExcelFormat(
          single(files),
          { format: options.excelFormat },
          onProgress,
        )
      case 'wordToMarkdown':
        return await wordToMarkdown(single(files), onProgress)
      case 'wordToTxt':
        return await wordToTxt(single(files), onProgress)
      case 'wordToHtml':
        return await wordToHtml(single(files), onProgress)
      case 'htmlToWord':
        return await htmlToWord(single(files), { fontSize: options.htmlFontSize }, onProgress)
      case 'wordFormatConvert':
        return await convertWordFormat(
          single(files),
          { format: options.wordFormat },
          onProgress,
        )
      case 'htmlToMarkdown':
        return await htmlToMarkdown(single(files), onProgress)
      case 'markdownToHtml':
        return await markdownToHtml(single(files), onProgress)
      case 'imageToPdf':
        return await imageToPdf(
          files,
          {
            pageSize: options.pdfPageSize,
            margin: options.pageMargin,
            orientation: options.orientation,
          },
          onProgress,
        )
      case 'imageToExcel':
        return await imageToExcel(
          single(files),
          { language: options.ocrLanguage, layout: options.ocrLayout },
          onProgress,
        )
      default:
        throw new Error('该转换功能尚未实现')
    }
  } catch (error) {
    throw normalizeConvertError(error)
  }
}

export type { ConvertOutput, ConvertOptions as DocConvertOptions }
