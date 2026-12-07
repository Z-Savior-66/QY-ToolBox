# 🧰 清砚工具箱

本地优先、隐私安全的在线工具箱。10 个分组、124 项工具，覆盖图片、音视频、文档、办公、数字计算、加密编码与单位换算。绝大多数处理在浏览器内完成，文件不上传服务器，无水印、无次数限制、无需注册。

线上地址：<https://z-savior-66.github.io/QY-ToolBox/>

## ✨ 特点

- **本地处理**：图片、音视频、文档与文本工具全部在浏览器内完成，文件不离开本机。
- **批量与队列**：支持多文件导入、分批追加、实时进度与任务取消，多文件结果自动打包为 ZIP。
- **两种主题、两种语言**：深色 / 浅色主题随系统或手动切换，中文 / English 界面一键切换。
- **四季动态背景**：背景随春夏秋冬自动切换，樱花、绿叶、银杏与雪花随风飘落，深色模式自动适配。
- **可安装**：支持 PWA，安装后可像桌面应用一样打开，常用页面断网可用。
- **响应式**：桌面端侧边栏与移动端抽屉导航，手机、平板均可操作。

## 📦 功能一览

### 🖼️ 图片处理（11）

- **压缩与格式转换**：支持 HEIC 解码，输出 JPG / PNG / WebP / AVIF / GIF / BMP / TIFF / ICO，可调质量与尺寸
- **图片水印**：文字或图片水印，支持颜色、透明度、旋转，十二个固定位置与随机分布
- **图片调色**：亮度、对比度、饱和度、曝光、色相、锐化、模糊等参数，附自动调色
- **常用尺寸**：朋友圈、小红书、微博、抖音、公众号封面、头像等预设，支持裁剪填充与完整显示
- **本地抠图**：按背景色去除相近像素，输出透明 PNG
- **图片拼接**：多图横向或纵向拼接，可调间距与背景色
- **AI 人脸修复**：基于 YuNet + GFPGAN 的本地模型，单图最多修复 8 张人脸
- **GIF 合并**：多个 GIF 按顺序拼接，可调帧间隔、宽度、颜色数与循环
- **GIF 裁剪**：按画面区域裁剪 GIF，可调输出宽度，支持 600 帧以内
- **SVG 转 PNG**：按目标尺寸栅格化 SVG
- **九宫格切图**：按 3 × 3 切成 9 张，保持原图分辨率，支持单张或打包下载

### 🎬 视频处理（10）

格式转换、压缩、裁剪、提取音频、添加音频、合并、调整尺寸、添加水印、去除水印、转 GIF。

- 输出 MP4 / MOV（H.264 + AAC）、WebM（VP9 / AV1 + Opus）、MKV
- 添加音频支持与原音轨混合、分别调节音量、设置起始时间与循环填充
- 去水印可按预览框选区域做模糊、马赛克或颜色填充
- 转 GIF 可调起止时间、帧率与宽度，默认截取前 10 秒

### 🎵 音频处理（8）

- **格式转换**：MP3 / WAV / AAC / OGG / FLAC 等常见格式互转
- **裁剪**：按时间区间截取片段
- **合并**：多段音频按顺序拼接
- **音量调整**：统一响度与增益
- **变速变调**：独立调整播放速度与音调
- **降噪**：基于 RNNoise 降低环境噪声与底噪
- **倒放**：将音频从尾到头倒序播放
- **压缩**：降低码率或采样率以减小体积

### 📄 文档处理（11）

- **PDF**：合并、拆分、压缩、提取指定页、删除页面、解锁、加密、添加水印、页面管理（排序 / 旋转 / 删除）
- **Excel**：多工作簿合并、按工作表或行数拆分

### 🔄 文档转换（26）

- **PDF 转出**：转 Word、Excel、PPT、文本、图片；PDF 格式转换（指定版本、生成线性化文件）
- **Office 转 PDF**：Word、Excel、PPT 转 PDF；Excel 转 PDF 可设置纸张、方向、重复标题行与网格线
- **Word 转换**：转 Markdown、TXT、HTML；输出 docx / .doc / html
- **Excel 转换**：转 JSON、CSV、HTML、TXT、Markdown；输出 xlsx / xls / ods / csv / html
- **数据与标记语言**：JSON 转 Excel、CSV 转 Excel、HTML 转 Word、HTML 转 Markdown、Markdown 转 HTML
- **图片**：图片转 PDF（按顺序合并）、图片转 Excel（本地 OCR 识别表格）

### 🧾 办公辅助（17）

二维码生成与解析、条形码生成与解析、文本对比、字数统计、大小写转换、文本去重、发票助手（二维码解析与税额计算）、图片 OCR、多语言 OCR、文字转图片、Markdown 编辑器、在线压缩、在线解压、随机密码生成、JSON 编辑器。

### 🔢 数字工具（8）

时间戳转换、进制转换、随机数生成、日期计算、百分比计算、人民币大写、进制转文本、文本转进制。

### 🔐 加密工具（12）

MD5、SHA-1、SHA-256、SHA-512、MD2 摘要；Base64 编码 / 解码；URL 编码 / 解码；UTF-8 编码 / 解码；AES 加解密。

### 📏 单位转换（15 类）

长度、面积、体积、质量、温度、速度、存储、时间、角度、能量、压力、电流、配速、频率、电压。

### 📥 视频解析（6 个平台）

抖音、快手、B 站、小红书、微博与通用直链，可下载视频、音频、封面与图集。

- 粘贴分享链接或整段分享文案即可，自动识别平台，短链自动展开
- 支持 `Ctrl + Enter` 快速解析，多平台结果分别展示
- 通用链接支持直链视频（MP4 / MOV / WebM / MKV 等）、音频（MP3 / M4A / WAV / FLAC 等）与图片（JPG / PNG / WebP / GIF / AVIF 等）
- 仅解析公开内容，需要登录或已删除的内容无法解析；解析结果中的媒体链接有时效，过期后重新解析即可

## 🛠️ 技术栈

- **框架**：Vue 3.5 + Vite 6 + TypeScript 5.7 + Tailwind CSS 4，PWA 由 vite-plugin-pwa 提供
- **图片**：Canvas + pica 重采样，Squoosh 同款 WASM 编码器（@jsquash 的 JPEG / WebP / AVIF / OxiPNG），HEIC 解码 heic2any，TIFF 编码 UTIF，GIF 编码 / 解析 gifenc 与 gifuct-js
- **音视频**：Mediabunny + WebCodecs，AAC / MP3 / FLAC 编码器，降噪使用 RNNoise WASM，变调使用 phase-vocoder
- **文档**：pdfjs-dist 读取与渲染、pdf-lib 生成、qpdf WebAssembly 处理 PDF 结构、@silurus/ooxml 渲染 Office、ExcelJS 与 SheetJS 读写表格、docx / pptxgenjs / mammoth / html-to-docx 处理 Word 与 PPT
- **文本与识别**：tesseract.js 本地 OCR，marked / turndown 处理 Markdown，diff 文本对比，DOMPurify 清洗 HTML
- **AI**：ONNX Runtime Web 运行 YuNet 与 GFPGAN，优先 WebGPU，不可用时回退 WASM
- **视觉**：tsParticles 季节粒子背景，按需加载
- **其它**：qrcode、jsQR、ZXing、JsBarcode、JSZip、FileSaver

## 🚀 快速开始

需要 Node.js 20 或更高版本，推荐使用最新版 Chrome / Edge。

```bash
npm install
npm run dev       # 启动本地开发服务器
npm run build     # 类型检查 + 打包到 dist/
npm run preview   # 预览构建结果
```

常用脚本：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | `vue-tsc` 类型检查后打包 |
| `npm run preview` | 本地预览构建产物 |
| `npm run typecheck` | 仅做类型检查 |
| `npm run lint` / `lint:fix` | ESLint 检查与自动修复 |
| `npm run format` / `format:check` | Prettier 格式化与检查 |
| `npm run fetch-models` | 下载 AI 模型与 OCR 语言包到 `public/models`（OCR 语言包位于 `public/models/tesseract`） |

AI 人脸修复首次使用会下载约 200MB 模型，之后由浏览器缓存。OCR 内置简体中文与英文语言包，其余语种按需从公共镜像加载。执行 `fetch-models` 可提前把模型与语言包下载到本地，未下载时自动回退到公共镜像。

安装为应用：在浏览器地址栏或菜单中点击「安装」，即可作为独立窗口打开。

## 📁 目录结构

```text
src/
  App.vue            应用外壳：导航、分组与工具切换
  components/        各工具界面组件
  composables/       主题、国际化、任务队列等组合式逻辑
  utils/             图片、音视频、文档、加密等处理实现
    docConvert/      文档转换管线
    office/          办公辅助工具
    digital/         数字计算工具
    security/        加密编码工具
    unit/            单位换算数据
  workers/           AI 人脸修复与 qpdf 的 Web Worker
  types/             共享类型定义
public/              静态资源：图标、AI 模型、ONNX Runtime、Tesseract
worker/              视频解析服务端
docs/                各模块实现说明
scripts/             开发、构建与资源准备脚本
```

## 📚 详细文档

- [图片处理](docs/image-processing.md)
- [音频处理](docs/audio-processing.md)
- [文档处理](docs/document-processing.md)
- [文档转换](docs/doc-convert.md)
- [办公辅助](docs/office-tools.md)
- [数字工具](docs/digital-tools.md)
- [加密工具](docs/security-tools.md)
- [单位转换](docs/unit-convert.md)
- [视频处理](docs/video-processing.md)
- [视频解析](docs/video-extract.md)

## ❓ 常见问题

- **音视频工具没有输出？** 依赖浏览器的 WebCodecs，Chrome / Edge 支持较完整，Safari 与部分旧版浏览器可能无法编码。
- **扫描版 PDF 转 Word 得到空白？** PDF 转文本类功能依赖文字层，扫描件请先使用「图片 OCR」识别。
- **加密 PDF 无法处理？** 页面类操作不支持加密文件，请先使用「PDF 解锁」移除密码。
- **视频解析提示解析失败？** 视频解析需要联网，链接失效或平台限制访问时会解析失败。
- **视频解析提示服务未连接？** 服务连接不上是网络问题，自行解决。
- **文件会上传吗？** 除视频解析需要访问平台公开页面外，其余工具均在本机完成，不会上传文件。

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。项目内第三方组件遵循各自协议：GFPGAN 为 Apache-2.0，YuNet 与 ONNX Runtime 为 MIT。
