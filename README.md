# 🖼️ 清砚工具箱｜本地离线图片、音频与视频处理工具

一款 **本地优先、隐私安全** 的媒体处理工具箱。  

图片、音频、视频、文档与办公处理**全程在浏览器本地完成，不上传服务器**，无水印、无压缩次数限制、保护用户隐私。仅「视频提取」需要在本机运行轻量解析服务，用于访问平台公开页面。

适合：图片压缩、格式转换、尺寸修改、批量处理、隐私脱敏、日常修图，以及音频转换、裁剪、合并、降噪和常用视频处理。

## ✨ 项目亮点

- **100% 本地处理**：图片不上传、不泄露、保护隐私

- **批量高速处理**：支持多文件并行、队列管理、实时进度

- **高质量压缩算法**：不失真压缩，比在线网站画质更好

- **全格式支持**：JPG / PNG / WebP / HEIC 解码转换

- **EXIF 隐私清除**：一键删除定位、相机、时间等隐私信息

- **深色/浅色双主题**，完美适配电脑、手机

- **PWA 离线可用**：可添加桌面、无网也能使用（AI 模型首次使用需联网下载）

- **AI 人脸修复**：GFPGAN + YuNet 本地重建老照片人脸，可选启用

- **视频处理**：格式转换、压缩、裁剪、提取/添加音频、合并、调整尺寸、文字水印（支持平滑随机移动）、视频去水印、视频转 GIF

- **音频处理**：格式转换、裁剪、合并、音量调整、变速变调、降噪、倒放、压缩

- **图片处理**：压缩、调色、水印、裁剪、拼接、GIF 裁剪、SVG 转 PNG 等

- **文档处理**：PDF 合并、拆分、压缩、提取、删除、解锁、添加水印、加密、页面管理，以及 Excel 合并、分割

- **办公辅助**：二维码 / 条形码生成解析、发票助手、图片 OCR、多语言 OCR、文本对比、字数统计、大小写转换、文本去重、文字转图片、Markdown 编辑器、在线压缩解压、随机密码生成、JSON 编辑器

- **视频提取**：解析抖音、快手、B 站、小红书、微博等平台链接，下载视频、音频、封面与图集，支持直链媒体

## 🛠️ 技术栈

- **框架**：Vue3 \+ Vite \+ TypeScript

- **样式**：Tailwind CSS v4

- **图片核心**：Pica（高质量缩放）、Squoosh 同款 WASM 编码器（MozJPEG / OxiPNG / libwebp / AVIF）

- **GIF 处理**：gifuct-js 解码、gifenc 编码

- **文档处理**：pdf-lib、qpdf WebAssembly、ExcelJS、JSZip

- **办公辅助**：qrcode、jsQR、ZXing、JsBarcode、Tesseract.js、diff、marked、DOMPurify

- **格式兼容**：heic2any（HEIC 解码）

- **AI 修复**：ONNX Runtime Web + GFPGAN v1.4 + YuNet

- **音视频处理**：Mediabunny、WebCodecs、Web Audio、RNNoise

- **视频提取**：Node 本地服务 \+ wujunwei928/parse-video（Go，MIT）

- **批量下载**：JSZip \+ FileSaver

- **EXIF 处理**：exifr

- **工程体验**：ESLint、Prettier

- **PWA**：vite\-plugin\-pwa

## 📦 功能列表

### ✅ 基础功能（MVP）

- 拖拽 / 点击批量上传图片

- 图片预览、删除、清空队列

- 高质量图片压缩（质量自定义）

- 图片尺寸缩放、比例锁定

- 图片旋转、基础裁剪

- 格式互转：JPG、PNG、WebP

- 一键清除 EXIF 隐私信息

- 单图下载 / 批量 ZIP 打包下载

### ✅ 进阶功能

- HEIC 手机照片在线解析转换

- 原图/处理后对比预览

- 实时处理进度、任务取消

- 超大图内存优化、容错处理

- 记忆用户上次配置

### ✅ 产品化功能

- 深色 / 浅色主题切换

- 移动端自适应

- PWA 离线访问、桌面快捷方式

- 完善错误提示、空状态、加载状态

- AI 人脸修复（GFPGAN + YuNet，按需下载模型，支持 WebGPU/WASM）

- 视频处理：格式转换、压缩、裁剪、提取/添加音频、合并、调整尺寸、文字水印、视频去水印、视频转 GIF

- 文档处理：PDF 合并、拆分、压缩、提取、删除、解锁、添加水印、加密、页面管理，以及 Excel 合并、分割

- 办公辅助：二维码 / 条形码、发票助手、OCR、文本对比与处理、Markdown 编辑器、在线压缩解压、随机密码、JSON 编辑器

- 视频提取：抖音、快手、B 站、小红书、微博等平台链接解析，视频 / 音频 / 封面 / 图集下载，支持直链媒体

## 🚀 快速运行

### 安装依赖

```Bash
npm install

# 可选：把 AI 模型与 OCR 中英文语言包下载到 public/models（推荐部署前执行，便于自托管）
npm run fetch-models
```

### 本地开发

```Bash
npm run dev
```

开发服务器会同时启动 Vite 与视频提取本地服务；解析引擎未安装时只提示，不影响其它功能。

### 项目打包

```Bash
npm run build
```

### 预览打包产物

```Bash
npm run preview
```

### 视频提取（需要本地解析服务）

```Bash
# 仅首次：安装解析引擎（会复用或下载 Go 工具链并构建）
npm run extract:setup

# 使用 npm run preview 或单独调试页面时：启动本地解析服务并保持终端运行
npm run extract
```

运行 `npm run dev` 时会自动启动解析服务，无需另外执行 `npm run extract`。公网部署版本暂不提供解析服务，侧边栏的「视频提取」会显示「即将上线」并禁用；需要在本机运行工具箱使用。解析引擎基于固定提交的开源项目构建，链接与 Cookie 只在本机与平台之间传递。详细说明、Cookie 配置与常见问题见 [docs/video-extract.md](docs/video-extract.md)。

## 📁 项目结构

```Plain Text
src
├── components           // 页面组件
│   ├── DropZone         // 拖拽上传区域
│   ├── FileList         // 图片任务队列
│   ├── ImageSetting     // 处理参数配置
│   └── ResultList       // 结果预览与下载
├── composables          // 组合式核心逻辑
│   ├── useImageProcess  // 图片处理核心
│   └── useTaskQueue     // 任务队列管理
├── utils                // 工具函数
│   ├── exif.ts          // EXIF 读写与清除
│   └── format.ts        // 文件格式处理
├── App.vue
└── main.ts
```

## 🧩 核心设计思路

1. **纯前端本地计算**

所有图像处理基于浏览器 Canvas \+ WASM 完成，**零服务端参与**，保证隐私安全、无服务器成本。

2. **任务队列机制**

采用串行任务队列，防止大图批量处理造成页面卡顿、内存溢出，体验稳定流畅。

3. **分层图像处理**

    - 基础缩放压缩使用 Pica，轻量高效

    - JPEG / PNG / WebP / AVIF 使用 Squoosh 同款 WASM 编码器，在浏览器内获得接近专业工具的压缩率和画质

4. **极致用户体验**

全程进度反馈、可随时取消任务、错误兜底、自适应多端、主题切换。

## 💡 后续迭代规划

- 文字 / 图片水印功能

- 图片调色：亮度、对比度、饱和度、模糊

- 社交尺寸预设：头像、封面、电商主图

- 图片九宫格切图、长图拼接

- 图片超清放大（WASM 本地模型）

## 🤖 AI 人脸修复

图片修复工具内置可选的 AI 人脸修复，使用 **GFPGAN v1.4 + YuNet**，通过 ONNX Runtime Web 在浏览器本地推理。

- 首次使用需下载约 200MB 模型与运行时，之后可离线使用
- 只重建检测到的人脸，背景细节仍由降噪/锐化参数控制
- 优先使用 WebGPU，浏览器不支持时自动回退 WASM
- 模型与运行时不会进入 PWA 预缓存，不影响普通功能的安装体积

部署、模型缓存与离线说明见 [docs/ai-face-restore.md](docs/ai-face-restore.md)。

文档处理的功能、依赖与限制见 [docs/document-processing.md](docs/document-processing.md)。

视频提取的安装、隐私说明、Cookie 与本地服务配置见 [docs/video-extract.md](docs/video-extract.md)。

## 📄 开源协议

MIT License · 免费学习、商用、二次修改均可
