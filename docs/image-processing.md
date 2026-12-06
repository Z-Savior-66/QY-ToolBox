# 图片处理

图片工具全部在浏览器本地完成，不上传文件。解码、旋转、缩放与绘制基于 **Canvas**，高质量重采样使用 **pica**（lanczos3）；编码使用 Squoosh 同款 WASM 编码器 **@jsquash**（JPEG / WebP / AVIF / OxiPNG）；HEIC 解码使用 **heic2any**，TIFF 编码使用 **UTIF**；GIF 合并与裁剪使用 **gifenc** 与 **gifuct-js**；AI 人脸修复使用 **ONNX Runtime Web** 运行 YuNet 与 GFPGAN。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| 压缩与格式转换 | Canvas 解码后按目标尺寸用 pica 重采样，导出 JPG / PNG / WebP / AVIF / GIF / BMP / TIFF / ICO |
| 图片水印 | 文字或图片水印，按图片宽度百分比定尺寸；支持十二个固定位置、居中、多位置与随机分布 |
| 图片调色 | 亮度、对比度、饱和度、鲜艳度、曝光、色相、噪点、色彩平衡、棕褐色、锐化、模糊；可自动分析参数 |
| 常用尺寸 | 头像、朋友圈、小红书、微博、抖音、公众号封面等预设，支持裁剪填充（cover）与完整显示（contain） |
| 本地抠图 | 按背景色去除相近像素，颜色容差与边缘羽化可调，输出透明 PNG |
| 图片拼接 | 多图横向或纵向拼接，可调间距与背景色，超限时等比缩小 |
| 图片修复 | 降噪 → 白平衡 → 色调 → 锐化的经典修复，可选叠加 AI 人脸重建 |
| GIF 合并 | 多图统一宽度后逐帧量化编码，可调帧间隔、宽度、背景色、颜色数与循环 |
| GIF 裁剪 | 按画面区域逐帧裁剪并重新编码，保留透明通道与帧延时 |
| SVG 转 PNG | 读取 SVG 固有尺寸或 viewBox，按目标宽高栅格化为 PNG |
| 九宫格切图 | 按 3 × 3 在原图分辨率下切片，支持单张或打包下载 |

## 图片处理

- 输入为浏览器可解码的位图（JPG、PNG、WebP、AVIF、GIF、BMP 等）以及 HEIC / HEIF；HEIC 先转为 JPEG 再处理。
- 输出格式为 `original` 时保持源格式；JPG、WebP、AVIF 可调质量，PNG、BMP、GIF、TIFF、ICO 为无损或固定编码。
- 旋转范围为 -180°~180°；缩放支持按百分比、宽、高、宽高同时指定与最长边等比缩放，可锁定宽高比。
- ICO 可选 16 / 32 / 48 / 64 / 128 / 256 尺寸，也可生成完整多尺寸图标；处理后可拆分单尺寸下载。
- 画布最长边限制 12000 像素、总像素限制 5000 万，超出后自动等比缩小以避免内存溢出。

## 水印与调色

- 水印尺寸为图片宽度的 1%~50%，不透明度 0~100%，旋转 -180°~180°；位置可多选，也可启用不规则分布。
- 不规则水印会忽略所选位置，随机生成 12 处位置、旋转角度与颜色，适合版权标记。
- 调色参数中亮度、对比度、饱和度以 100 为原样（0~200），曝光 ±2 档光圈换算，色相 -180°~180°，鲜艳度与色彩平衡 -100~100，噪点、棕褐色、锐化、模糊为 0~100。
- 「自动调色」先缩放采样分析，再生成基础亮度、对比度、饱和度与鲜艳度参数。

## 抠图、拼接与切图

- 抠图以选取的背景色为基准，容差 0~100 决定去除范围，羽化 0~100 平滑边缘；结果固定为透明 PNG。
- 拼接以首图方向为基准，其余图片等比缩放对齐；画布超限时按最长边与总面积等比缩小。
- 九宫格按原图分辨率裁剪对应区域，不应用旋转、缩放、水印等参数，便于平台九宫格发布。

## 处理顺序

1. 旋转与缩放（或常用尺寸画框、九宫格切片）
2. 经典修复
3. AI 人脸修复
4. 本地抠图
5. 调色
6. 水印
7. 编码导出

## GIF

- GIF 合并统一到最大宽度（上限 1200 像素），各帧垂直居中，调色板可选 64 / 128 / 256 色，帧间隔最小 20 毫秒。
- GIF 裁剪保留逐帧 disposal 处理，避免透明区域残影；输出宽度上限 4096 像素。
- 两个 GIF 功能均最多处理 600 帧，超出会提示并停止。

## AI 人脸修复

- 人脸检测使用 YuNet 2023mar（MIT，约 233KB），人脸重建使用 GFPGAN v1.4 fp16（Apache-2.0，约 170MB），推理运行时为 ONNX Runtime Web 1.31（MIT），优先 WebGPU，不可用时回退 WASM。
- 推理在 Web Worker 中执行，处理大图时页面保持可交互；只重建检测到的人脸，背景仍由经典修复参数处理。
- 单张图片最多处理 8 张人脸，检测尺寸 640，人脸裁剪 512；尺寸过小或被遮挡的人脸会自动跳过。
- AI 效果不出现在实时预览中，只作用于最终处理结果。
- WebGPU 可用时每张人脸通常约 1~3 秒；仅 WASM 时明显更慢。模型首次加载还需数秒。

## 模型与运行时体积

| 文件 | 体积 | 用途 |
| --- | --- | --- |
| `public/models/yunet_2023mar.onnx` | 233KB | 人脸检测与 5 点关键点 |
| `public/models/gfpgan_v1.4_fp16.onnx` | 170MB | 512×512 人脸重建 |
| `public/ort/ort.webgpu.min.mjs` | 约 200KB | ONNX Runtime Web 入口 |
| `public/ort/ort-wasm-simd-threaded.jsep.wasm` | 29.5MB | WebGPU / WASM 运行时 |

首次启用 AI 需要下载约 200MB，下载完成后写入浏览器缓存，之后可离线使用。

## 模型加载

- 模型文件与 ONNX Runtime 不随应用预缓存，首次启用 AI 时按需下载，完成后写入 Cache Storage，之后可离线使用。
- 下载顺序：同源 `models/` 目录，其次公共镜像 `hf-mirror.com`，最后 `huggingface.co`。
- ONNX Runtime 的 JS / WASM 文件位于 `public/ort/`，随页面静态资源一同提供。

## 依赖与限制

- 图片全程在浏览器本地处理，不会上传；AI 功能只下载模型文件。
- AI 模型与运行时不会进入 PWA 预缓存，安装包体积保持轻量；首次使用 AI 时才按需下载并缓存。
- 超大图片会按最长边与总像素上限自动缩小，输出分辨率可能低于原图。
- 抠图基于颜色距离，背景与主体颜色接近时需要调低容差并配合羽化。
- HEIC 解码后统一转为 JPEG，HEIC 的透明通道与部分元数据不会保留。
- 实际可用编码取决于浏览器对 Canvas 与 WASM 的支持，推荐 Chrome / Edge。

## 相关文件

- `src/utils/image.ts`：解码、缩放、修复、抠图、调色、水印、拼接、GIF 合并与导出
- `src/utils/watermark.ts`：文字水印绘制
- `src/utils/presets.ts`：常用尺寸预设
- `src/utils/svg.ts`：SVG 解析与栅格化
- `src/utils/gifCrop.ts`：GIF 探测与逐帧裁剪
- `src/utils/aiFaceRestore.ts`：AI 人脸修复调度
- `src/workers/aiFaceRestore.worker.ts`：模型加载与推理 Worker
- `src/components/ImagePreview.vue`、`ImageSettings.vue`：图片处理界面
- `src/components/WatermarkSettings.vue`、`ColorSettings.vue`、`PresetSettings.vue`、`CutoutSettings.vue`、`StitchSettings.vue`、`GifSettings.vue`、`GridSettings.vue`：各工具设置面板
- `src/components/GifTool.vue`、`GifCropTool.vue`、`SvgToPngTool.vue`、`StitchTool.vue`：独立工具界面
- `scripts/copy-ort.mjs`、`scripts/fetch-models.mjs`：运行时与模型准备
