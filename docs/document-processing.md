# 文档处理

文档工具全部在浏览器本地完成，不上传文件。PDF 页面操作与叠加文字层基于 **pdf-lib**，结构检查、压缩与加解密使用 **qpdf WebAssembly**，页面渲染与文字提取使用 **pdfjs-dist**，文本对比使用 **diff**，OCR 使用 **tesseract.js**，Excel 处理使用 **ExcelJS**，拆分结果通过 **JSZip** 打包。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| PDF 合并 | pdf-lib `copyPages` 按列表顺序合并，支持调整文件顺序 |
| PDF 拆分 | 按每份页数拆分；多文件打包为 ZIP |
| PDF 压缩 | qpdf `optimize` 做无损结构优化：压缩数据流、重压缩 Flate、移除无用对象，可选线性化 |
| PDF 提取 | 按 `1-3,5,8-10` 页码范围复制页面生成新 PDF |
| PDF 删除 | 解析页码范围后删除指定页，禁止删除全部页面 |
| PDF 解锁 | qpdf `decrypt` 移除密码与权限限制，需要原密码 |
| PDF 添加水印 | 用 Canvas 将文字渲染为透明 PNG，再嵌入每页；支持中文、平铺/居中/右下角、字号、颜色、透明度和旋转 |
| PDF 加密 | qpdf `encrypt` 使用 AES-256，支持打开密码、所有者密码和打印/复制/修改权限 |
| PDF 页面管理 | 页面列表支持拖动顺序（上移/下移）、旋转 90°、删除和重置 |
| PDF OCR | pdfjs 渲染页面，tesseract.js 识别文字，pdf-lib 以透明文字叠加层写回，生成可搜索 PDF |
| PDF 提取图片 | 读取 pdfjs 操作符列表中的内嵌图像对象，解码 RGBA / RGB / 1 位灰度并导出 PNG；多图打包 ZIP |
| PDF 页码 | 按位置、起始页码、字号与边距为每页绘制页码 |
| PDF 页面裁剪 | 用 `setCropBox` 裁掉四边页边距，单位毫米、应用于全部页面 |
| PDF 表单填写 | 遍历 AcroForm 字段，文本框、复选框、单选、下拉与列表写入值，可选扁平化 |
| PDF 图片盖章 | 在九宫格位置嵌入 PNG / JPG 图片，可调宽度百分比、透明度与边距 |
| PDF 文本对比 | pdfjs 逐页提取文字，CJK 用 `diffChars`、其余用 `diffWords`，按页展示增删差异 |
| PDF 修复 | qpdf `check` 输出结构警告，`--object-streams=generate` 重写文件修复交叉引用与损坏对象 |
| PDF 多页拼版 | `embedPages` 嵌入全部页面，按 2 / 4 / 6 / 9 宫格缩放绘制到 A4、Letter 或原页面尺寸的新页面 |
| PDF 手写签名 | pdfjs 逐页渲染预览并支持翻页、缩放；Canvas 签名板基于 Pointer Events 书写、二次贝塞尔中点平滑，支持多色、线宽、撤销、清空、localStorage 常用签名与导入透明签名图；签名和日期戳按显示页坐标摆放，可拖拽、四角等比缩放、删除；pdf-lib 嵌入高清 PNG 并按页面旋转角写入新 PDF |
| Excel 合并 | ExcelJS 读取多个工作簿，通过 `worksheet.model` 复制工作表，保留样式、合并单元格和图片 |
| Excel 分割 | 按工作表拆分为多个文件，或按行数拆分并重复标题行；多文件打包为 ZIP |

## PDF 增强与 OCR

- OCR 将页面按最长边约 2200 像素渲染后识别，按行写入 `opacity: 0` 的透明文字，页面外观不变，复制、搜索与 PDF 转文本可读取文字层；页面旋转会同步换算文字坐标与旋转角。
- 中文文字层使用 Noto Sans SC 子集字体，仅在识别语种包含中文时加载；置信度低于 25 的行不写入。
- 文本对比最多读取前 200 页，单页差异片段上限 4000 段、文本上限 60000 字符，超出会截断；扫描件没有文字层，需先运行 PDF OCR。
- PDF 修复可打开 pdf-lib 无法解析的损坏文件：先执行 qpdf 结构检查，警告会逐条列出，再重写为规范 PDF；修复不保证恢复已丢失的对象。
- 多页拼版保持原页面方向，2 宫格自动横排；页边距与格间距以毫米为单位，页面按比例缩放居中，不裁剪内容。
- 页码、裁剪与盖章作用于全部页面；裁剪边距之和超过页面尺寸时会拒绝处理；盖章仅接受 PNG / JPG，透明 PNG 可直接作为电子印章。
- 提取图片只导出页面内嵌的位图，矢量图形与文字不会包含；可设置最小边长过滤图标与装饰，保留透明通道，多图按“页码-序号”命名后打包。

## PDF 手写签名

- 签名板使用 Pointer Events 同时支持鼠标、手指与触控笔，笔迹按相邻采样点中点做二次贝塞尔平滑；放置或保存前裁剪透明边缘，保留高清 PNG。
- 签名与日期戳的位置记录在旋转后显示页面的坐标（左上角为原点，单位 pt），写入时结合页面 CropBox 与 `/Rotate` 换算为 PDF 用户坐标并反向旋转图片，使旋转页面上的签名保持正立、位置与预览一致。
- 可开启「同时添加日期戳」在签名下方附带日期，也可单独选择日期添加到当前页；日期戳按约 3 倍显示字号渲染为透明 PNG 后嵌入。
- 常用签名保存在浏览器 `localStorage`（`qingyan-toolbox:pdf-signatures:v1`），最多 12 个，仅保存在本机，清除浏览器数据后会丢失。
- 预览中拖动、缩放即时更新叠加层，导出时一次性写入；预览缩放只影响显示，不影响写入尺寸。

## 依赖与限制

- PDF 页面操作不处理加密文档；遇到加密 PDF 时请先使用「PDF 解锁」。
- PDF 手写签名不处理加密文档；常用签名保存在本机浏览器，不会上传。
- PDF 压缩是无损优化，不会降低图片分辨率；扫描件/图片型 PDF 的体积下降可能有限。
- PDF 水印以图片形式嵌入，页面文字层不会被修改。
- Excel 支持 `.xlsx` / `.xlsm`；不支持旧版 `.xls`。
- Excel 按行数拆分保留单元格值和样式，跨拆分边界的合并单元格不会自动重建。
- qpdf WebAssembly 与前端库会进入 PWA 预缓存，首次安装体积会相应增加；安装后可离线使用。

## 相关文件

- `src/utils/pdf.ts`：PDF 页面操作、水印、压缩、加解密入口
- `src/utils/pdfExtra.ts`：页码、裁剪、表单、盖章、对比、修复与拼版
- `src/utils/pdfSignature.ts`：签名坐标换算、位置调整与 PDF 写入
- `src/utils/pdfOcr.ts`：可搜索 PDF 生成
- `src/utils/docConvert/pdfImages.ts`：PDF 内嵌图片提取
- `src/utils/qpdf.ts`：qpdf Worker 封装（含结构检查）
- `src/workers/qpdf.worker.ts`：qpdf WebAssembly Worker
- `src/utils/excel.ts`：Excel 合并与拆分
- `src/components/PdfTool.vue`：PDF 页面工具界面
- `src/components/PdfExtraTool.vue`：PDF 增强工具界面
- `src/components/PdfSignatureTool.vue`：PDF 手写签名界面
- `src/components/PdfOcrTool.vue`：PDF OCR 界面
- `src/components/PdfImagesTool.vue`：PDF 图片提取界面
- `src/components/ExcelTool.vue`：Excel 工具界面
- `src/components/DocDropZone.vue`：文档上传区
- `src/utils/docFeatures.ts`：文档工具列表（21 项）
