# 文档处理

文档工具全部在浏览器本地完成，不上传文件。PDF 页面操作基于 **pdf-lib**，压缩与加解密使用 **qpdf WebAssembly**，Excel 处理使用 **ExcelJS**，拆分结果通过 **JSZip** 打包。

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
| Excel 合并 | ExcelJS 读取多个工作簿，通过 `worksheet.model` 复制工作表，保留样式、合并单元格和图片 |
| Excel 分割 | 按工作表拆分为多个文件，或按行数拆分并重复标题行；多文件打包为 ZIP |

## 依赖与限制

- PDF 页面操作不处理加密文档；遇到加密 PDF 时请先使用「PDF 解锁」。
- PDF 压缩是无损优化，不会降低图片分辨率；扫描件/图片型 PDF 的体积下降可能有限。
- PDF 水印以图片形式嵌入，页面文字层不会被修改。
- Excel 支持 `.xlsx` / `.xlsm`；不支持旧版 `.xls`。
- Excel 按行数拆分保留单元格值和样式，跨拆分边界的合并单元格不会自动重建。
- qpdf WebAssembly 与前端库会进入 PWA 预缓存，首次安装体积会相应增加；安装后可离线使用。

## 相关文件

- `src/utils/pdf.ts`：PDF 页面操作、水印、压缩、加解密入口
- `src/utils/qpdf.ts`：qpdf Worker 封装
- `src/workers/qpdf.worker.ts`：qpdf WebAssembly Worker
- `src/utils/excel.ts`：Excel 合并与拆分
- `src/components/PdfTool.vue`：PDF 工具界面
- `src/components/ExcelTool.vue`：Excel 工具界面
- `src/components/DocDropZone.vue`：文档上传区
- `src/utils/docFeatures.ts`：文档工具列表
