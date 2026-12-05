/** PDF.js 预览渲染入口，按需加载以减小首屏体积 */
import * as pdfjs from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerPort = new Worker(workerSrc, { type: 'module' })

export { pdfjs }
export type { PDFDocumentProxy } from 'pdfjs-dist'
