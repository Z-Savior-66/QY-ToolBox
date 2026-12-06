# 🧰 清砚工具箱

一款 **本地优先、隐私安全** 的在线工具箱，覆盖图片、音视频、文档、办公、数字计算、加密编码与单位换算。

绝大多数功能**在浏览器本地完成，不上传服务器**，无水印、无次数限制。仅两个例外：站点建议会跳转到 GitHub Issue 提交页；「视频解析」需要本机解析服务或 Cloudflare Worker 访问平台公开页面。

线上地址：<https://z-savior-66.github.io/QY-ToolBox/>

## ✨ 项目亮点

- **本地处理**：文件与输入内容不离开设备，保护隐私
- **开箱即用**：10 个功能分组、124 项工具，无需安装客户端
- **批量处理**：多文件批量导入、任务队列、实时进度与取消
- **专业算法**：Squoosh 同款 WASM 编码器、qpdf、Mediabunny、ONNX Runtime
- **双主题双语言**：深色 / 浅色主题，中文 / English 界面
- **多端适配**：桌面悬浮侧栏与移动端抽屉导航，手机可用
- **PWA 离线可用**：可添加到桌面，断网也能打开（AI 模型与 OCR 语言包首次使用需联网下载）

## 📦 功能一览

### 🖼️ 图片处理（11 项）

图片压缩与格式转换（支持 HEIC 解码，可输出 JPG / PNG / WebP / AVIF / GIF / BMP / TIFF / ICO）、图片水印、图片调色、常用尺寸预设、本地抠图、图片拼接、图片修复（AI 人脸修复）、GIF 合并、GIF 裁剪、SVG 转 PNG、九宫格切图

支持拖拽批量导入、原图对比预览、导出时自动清除 EXIF、单张下载与 ZIP 打包。

### 🎬 视频处理（10 项）

格式转换、视频压缩、视频裁剪、提取音频、添加音频、视频合并、调整尺寸、添加水印（支持平滑随机移动）、视频去水印、视频转 GIF

### 🎧 音频处理（8 项）

格式转换、音频裁剪、音频合并、音量调整、变速变调、音频降噪、音频倒放、音频压缩

### 📄 文档处理（11 项）

PDF 合并、PDF 拆分、PDF 压缩、PDF 提取、PDF 删除、PDF 解锁、PDF 加密、PDF 添加水印、PDF 页面管理、Excel 合并、Excel 分割

### 🔄 文档转换（26 项）

PDF 转 Word / Excel / PPT / 文本 / 图片，Word 转 PDF / TXT / HTML / Markdown，Excel 转 PDF / JSON / CSV / HTML / TXT / Markdown，PPT 转 PDF，JSON 转 Excel，图片转 PDF / Excel，CSV 转 Excel，HTML 转 Word / Markdown，Markdown 转 HTML，以及 PDF / Word / Excel 的格式转换

### 🧾 办公辅助（17 项）

二维码生成与解析、条形码生成与解析、文本对比、字数统计、大小写转换、文本去重、发票助手、图片 OCR、多语言 OCR、文字转图片、Markdown 编辑器、在线压缩、在线解压、随机密码生成、JSON 编辑器

### 🔢 数字工具（8 项）

时间戳转换、进制转换、随机数生成、日期计算、百分比计算、人民币大写、进制转文本、文本转进制

### 🔐 加密工具（12 项）

MD5、SHA-1、SHA-256、SHA-512、MD2 摘要，Base64 编解码，URL 编解码，UTF-8 编解码，AES 加密解密

摘要支持文本与文件两种输入，可输出十六进制或 Base64；AES 使用 AES-GCM 256 + PBKDF2-SHA256，密文自带盐与 IV，并兼容 OpenSSL / crypto-js 格式。

### 📏 单位转换（15 类）

长度、面积、体积、质量、温度、速度、存储、时间、角度、能量、压力、电流、配速、频率、电压

双向实时换算，并列出同类全部单位的对照结果。

### ⬇️ 视频解析（6 个平台）

抖音、快手、B 站、小红书、微博、通用链接，可下载视频、音频、封面与图集

本机版支持全部平台，需要运行轻量解析服务；线上版通过 Cloudflare Worker 解析各平台公开内容，通用链接仅支持直链媒体。未配置 Worker 地址时，线上视频解析显示「敬请期待」并禁用。

## 🛠️ 技术栈

- **框架**：Vue 3.5 + Vite 6 + TypeScript 5.7（`<script setup>`）
- **样式**：Tailwind CSS v4
- **图片核心**：Pica（高质量缩放）、Squoosh 同款 WASM 编码器（MozJPEG / OxiPNG / libwebp / AVIF）
- **GIF 处理**：gifuct-js 解码、gifenc 编码
- **音视频**：Mediabunny、WebCodecs、Web Audio、RNNoise
- **文档处理**：pdf-lib、pdfjs-dist、qpdf WebAssembly、@silurus/ooxml、ExcelJS、SheetJS、docx、pptxgenjs、mammoth、html-to-docx
- **批量下载**：JSZip 打包、file-saver 保存
- **办公辅助**：qrcode、jsQR、ZXing、JsBarcode、Tesseract.js、diff、marked、turndown、DOMPurify
- **加密编码**：Web Crypto API（SHA-1 / SHA-256 / SHA-512、AES-GCM、PBKDF2），MD5 / MD2 纯 JS 实现
- **AI 修复**：ONNX Runtime Web + GFPGAN v1.4 + YuNet
- **格式兼容**：heic2any（HEIC 解码）、utif（TIFF 编码）
- **视频解析**：Node 本地服务 + wujunwei928/parse-video（Go，MIT）；线上版使用 Cloudflare Workers 解析各平台公开内容
- **PWA**：vite-plugin-pwa
- **工程体验**：ESLint、Prettier、vue-tsc

## 🚀 快速开始

建议使用 Node.js 20 或更高版本。

### 安装依赖

```bash
npm install
```

可选：把 AI 模型与 OCR 语言包下载到 `public/models`，便于自托管（不执行时使用公共镜像）：

```bash
npm run fetch-models
```

### 本地开发

```bash
npm run dev
```

开发服务器会同时启动 Vite 与视频解析本地服务；解析引擎未安装时只提示，不影响其它功能。

### 构建与预览

```bash
npm run build     # 类型检查 + 打包，产物在 dist/
npm run preview   # 预览打包结果
```

### 其它脚本

```bash
npm run typecheck    # 仅做类型检查
npm run lint         # ESLint
npm run format       # Prettier 格式化
```

### 视频解析

本机版支持全部平台：

```bash
# 仅首次：安装解析引擎（会复用或下载 Go 工具链并构建）
npm run extract:setup

# 使用 npm run preview 或单独调试页面时：启动解析服务并保持终端运行
npm run extract
```

`npm run dev` 会自动启动解析服务，无需另外执行 `npm run extract`。解析引擎基于固定提交的开源项目构建，链接与 Cookie 只在本机与平台之间传递。

线上版通过 Cloudflare Worker 解析各平台公开内容：

```bash
npm run extract:worker:dev      # 本地调试 Worker
npm run extract:worker:deploy   # 部署到 Cloudflare Workers
```

部署前需配置 `MEDIA_SIGNING_KEY`，部署后把 Worker 地址写入 `VITE_EXTRACT_SERVICE_URL`。GitHub Pages 工作流会读取仓库变量 `VITE_EXTRACT_SERVICE_URL`；未配置时线上视频解析保持「敬请期待」。详见 [视频解析](docs/video-extract.md)。

## 📁 项目结构

```text
清砚工具箱
├── .github/
│   └── workflows/deploy-pages.yml   # GitHub Pages 自动部署
├── docs/                    # 功能实现与部署说明
├── public/                  # 图标、AI 模型、OCR 语言包、ORT 运行时
├── scripts/
│   ├── dev.mjs              # 同时启动 Vite 与本地解析服务
│   ├── extract-setup.mjs    # 安装视频解析引擎
│   ├── extract-service.mjs  # 视频解析本地服务
│   ├── extract/             # 解析引擎补丁与平台适配
│   ├── fetch-models.mjs     # 下载 AI / OCR 资源
│   └── copy-ort.mjs / copy-tesseract.mjs   # 构建前拷贝运行时
├── worker/                  # Cloudflare Workers 线上视频解析服务
├── src/
│   ├── components/
│   │   ├── digital/         # 数字工具
│   │   ├── office/          # 办公辅助
│   │   ├── security/        # 加密工具
│   │   ├── unit/            # 单位转换
│   │   └── *.vue            # 图片 / 音视频 / 文档工具与通用组件
│   ├── composables/
│   │   ├── useI18n.ts       # 中英文文案与切换
│   │   ├── *I18n.ts         # 各模块文案分片
│   │   ├── useTaskQueue.ts  # 图片批量任务队列
│   │   ├── useTheme.ts      # 深浅色主题
│   │   └── useCopyFeedback.ts
│   ├── types/               # 类型定义
│   ├── utils/
│   │   ├── *Features.ts     # 各分组的功能描述符
│   │   ├── security/  digital/  unit/  office/  docConvert/
│   │   ├── image.ts  video.ts  audio.ts  pdf.ts  excel.ts ...
│   │   └── format.ts  presets.ts  aiFaceRestore.ts
│   ├── workers/             # Web Worker（AI 修复、qpdf）
│   ├── App.vue              # 侧边栏、工具面板与全局布局
│   └── main.ts
└── vite.config.ts
```

## 🧩 核心设计

1. **纯前端本地计算**

   图像基于 Canvas + WASM，音视频基于 WebCodecs，文档基于 WASM 与纯 JS 库，均不经过服务器。计算密集任务放入 Web Worker，避免阻塞界面。

2. **功能描述符驱动**

   每个分组由 `src/utils/*Features.ts` 中的描述符数组定义，`App.vue` 据此渲染侧边栏并挂载对应面板组件。新增工具只需补充描述符、组件与文案，不必改动导航逻辑。

3. **任务队列**

   图片批量处理采用串行队列，逐张处理并支持取消，避免大文件批量处理导致卡顿或内存溢出。

4. **按需加载**

   AI 模型、OCR 语言包与解析引擎按需加载，不进入 PWA 预缓存，保证普通功能的安装体积。

## 📚 详细文档

- [AI 人脸修复](docs/ai-face-restore.md)：模型、推理运行时与离线缓存
- [文档处理](docs/document-processing.md)：PDF / Excel 功能的实现与限制
- [文档转换](docs/doc-convert.md)：各格式转换的实现方式
- [视频处理](docs/video-processing.md)：编码管线与格式支持
- [视频解析](docs/video-extract.md)：本机服务、Cloudflare Worker、隐私说明与 Cookie 配置

## ☁️ 部署

项目按 Vite 构建，默认部署到 GitHub Pages：

```bash
npm run build
```

- 推送到 `main` 后由 `.github/workflows/deploy-pages.yml` 自动构建并发布，站点位于 `https://z-savior-66.github.io/QY-ToolBox/`
- 项目站点位于 `/<仓库名>/` 下，工作流通过 `PAGES_BASE` 传入仓库名；本地验证可执行 `PAGES_BASE=QY-ToolBox npm run build`，再运行 `PAGES_BASE=QY-ToolBox npm run preview`
- 线上视频解析需要先在 Cloudflare Workers 部署 `worker/`，并把 Worker 地址写入仓库变量 `VITE_EXTRACT_SERVICE_URL`；未配置时该分组保持「敬请期待」
- GitHub Pages 为纯静态托管，站点建议会跳转到 GitHub Issue 提交页（需要 GitHub 账号）
- `public/ort`、`public/tesseract` 由构建前脚本生成，不纳入 Git；OCR 语言包在构建时下载并随站点发布，AI 模型不随仓库发布，运行时回退到公共镜像

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源，免费学习、商用、二次修改均可，使用时请保留版权声明。

项目内集成的第三方组件遵循各自协议：AI 修复模型 GFPGAN 采用 Apache-2.0，YuNet 与 ONNX Runtime 采用 MIT；视频解析所用的 wujunwei928/parse-video 采用 MIT；线上解析思路参考 pwh-pwh/douyinVd（MIT）。
