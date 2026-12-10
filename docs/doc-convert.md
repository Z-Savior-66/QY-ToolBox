# 文档转换

文档转换工具全部在浏览器本地完成，不上传文件。PDF 读取与渲染使用 **pdfjs-dist**，PDF 生成使用 **pdf-lib**；Office 文档转 PDF 使用 **@silurus/ooxml** 渲染；Office 数据读写使用 **SheetJS**、**ExcelJS**、**docx**、**pptxgenjs**、**mammoth**、**html-to-docx**；Markdown 互转使用 **turndown** 与 **marked**；图片文字识别使用 **tesseract.js**；PDF 结构转换使用 **qpdf WebAssembly**；多文件结果通过 **JSZip** 打包。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| PDF 转 Word | pdfjs 提取文本、坐标、字号与加粗信息，按行聚类后通过 docx 重建段落、对齐与间距 |
| PDF 转 Excel | 按横坐标聚类列，逐行写入工作表；可将所有页面合并到同一工作表 |
| PDF 转 PPT | 每页渲染为 JPEG，铺满等比例幻灯片 |
| PDF 转文本 | 按页提取文字层，多个页面顺序拼接 |
| PDF 转图片 | 支持 PNG/JPEG、36–600 DPI 与页码范围；多页打包为 ZIP |
| PDF 转 Markdown | pdfjs 提取文本与字号，按行聚类识别标题与段落，转换项目符号 / 编号列表并转义 Markdown |
| 扫描件转 Word | pdfjs 渲染扫描页或读取图片，tesseract.js 逐页 OCR，按行写入 DOCX 并分页 |
| PDF 格式转换 | qpdf 重写 PDF 结构，可指定 PDF 版本并生成线性化文件 |
| Word 转 PDF | @silurus/ooxml 逐页渲染画布，嵌入 PDF 页面 |
| Excel 转 PDF | ExcelJS/SheetJS 读取样式、合并单元格、列宽行高，自绘表格并分页；支持纸张、方向、重复标题行与网格线 |
| PPT 转 PDF | @silurus/ooxml 逐页渲染幻灯片，嵌入 PDF 页面 |
| 图片转 PDF | 按选择顺序合成；支持 A4/Letter/按图片尺寸、页边距与方向 |
| 图片转 Excel | 本地 tesseract.js OCR，支持中文、英文与中英混合；表格模式按文字坐标分列 |
| JSON 转 Excel | 对象数组、二维数组或多对象按属性拆分工作表，自动列宽 |
| Excel 转 JSON | 单表输出对象数组，多表按工作表名分组 |
| CSV 转 Excel | SheetJS 解析 CSV 并生成工作簿 |
| Excel 格式转换 | 输出 xlsx / xls / ods / csv / html |
| Excel 转 CSV | 单表直接导出，多表打包 ZIP；UTF-8 带 BOM |
| Excel 转 HTML | 带表格样式的完整 HTML 页面 |
| Excel 转 TXT | 制表符分隔，多个工作表分段输出 |
| Excel 转 Markdown | GFM 表格，多个工作表带标题分段 |
| Word 转 Markdown | mammoth 转 HTML 后经 turndown + GFM 插件转 Markdown，表格转换为管道表格 |
| Word 转 TXT | mammoth 提取纯文本 |
| Word 转 HTML | mammoth 转换并包裹完整 HTML 文档 |
| Word 格式转换 | 输出 docx / 兼容 HTML 的 .doc / html |
| HTML 转 Word | html-to-docx 生成 docx，支持正文字号 |
| HTML 转 Markdown | turndown + GFM，表格首行自动规范为表头 |
| Markdown 转 HTML | marked 解析并生成带样式的完整 HTML |

## 批量转换与输出

- 所有功能都支持一次选择多个文件，也可分批追加。
- 图片转 PDF 会把所有图片按列表顺序合并为一个 PDF；列表支持上移、下移调整顺序。
- 其余功能逐个文件转换，结果多于一个时自动打包为 ZIP；同名输出会自动追加序号避免覆盖。
- 转换过程中按文件数汇总进度，单个文件失败会中止本次批量任务并提示错误。

## Markdown 与 OCR

- PDF 转 Markdown 按字号相对正文的大小识别三级标题，按行距与缩进合并段落；项目符号、编号与缩进列表会转为标准 Markdown 列表，特殊字符自动转义。
- 扫描件转 Word 支持扫描版 PDF 与 JPG / PNG / WebP 等图片，多页自动分页；OCR 逐行写入 DOCX，字体与段距统一，首次使用按需加载所选语言包。
- 两种 OCR 转换均在本地 Web Worker 中运行，图片不会上传。

## 依赖与限制

- PDF 转 Word / Excel / 文本依赖文本层；扫描版 PDF 会提示无文字，可先使用 OCR 工具。
- Word / PPT 仅支持 `.docx` / `.pptx`，旧版 `.doc` / `.ppt` 需先另存为新格式。
- 加密 PDF 需先使用「文档处理 → PDF 解锁」移除密码。
- Office 转 PDF 的结果为页面图片组成的 PDF，文字不可选中；复杂排版可能与原文档存在细微差异。
- Excel 转 PDF 单表最多 20000 行、200 列，超宽表格自动横向分页。
- 图片转 Excel 的识别精度取决于图片清晰度、语言和布局；首次 OCR 需加载语言包，之后按需缓存。
- Tesseract Worker、WASM 核心与语言包不进入 PWA 预缓存，首次使用时从本地资源加载并缓存。

## 相关文件

- `src/utils/docConvert/pdfConvert.ts`：PDF 转 Word/Excel/PPT/文本/图片/Markdown 与格式转换
- `src/utils/docConvert/ocrToWord.ts`：扫描件与图片 OCR 转 Word
- `src/utils/docConvert/officeToPdf.ts`：Word/Excel/PPT 转 PDF
- `src/utils/docConvert/dataConvert.ts`：JSON/CSV/Excel 数据互转
- `src/utils/docConvert/wordConvert.ts`：Word 转 Markdown/TXT/HTML 与格式转换
- `src/utils/docConvert/markupConvert.ts`：HTML 与 Markdown 互转
- `src/utils/docConvert/imageConvert.ts`：图片转 PDF 与 OCR 转 Excel
- `src/utils/docConvert/common.ts`：错误归一、画布 PDF 构建、文本解码与 ZIP 打包
- `src/utils/docConvert/index.ts`：转换功能统一入口
- `src/components/DocConvertTool.vue`：转换界面与选项
- `src/components/ConvertDropZone.vue`：文件上传区
- `src/utils/convertFeatures.ts`：侧边栏转换工具列表
- `scripts/copy-tesseract.mjs`：复制 Tesseract Worker 与 WASM 核心
- `src/types/turndown-plugin-gfm.d.ts`：GFM 插件类型声明
