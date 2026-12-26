# 图片处理

图片工具全部在浏览器本地完成，不上传文件。解码、旋转、缩放与绘制基于 **Canvas**，高质量重采样使用 **pica**（lanczos3）；编码使用 Squoosh 同款 WASM 编码器 **@jsquash**（JPEG / WebP / AVIF / OxiPNG）；HEIC 解码使用 **heic2any**，TIFF 编码使用 **UTIF**；GIF 合成与裁剪使用 **gifenc** 与 **gifuct-js**；自由裁剪基于 **cropperjs**，EXIF 读取使用 **exifr**；画笔局部消除使用自研 **Telea 快速行进修复算法**（Fast Marching Method Inpainting）并在 Web Worker 中运行；AI 人脸修复、主体抠图与高清放大使用 **ONNX Runtime Web** 运行 YuNet、GFPGAN、U2NetP 与 Swin2SR。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| 压缩与格式转换 | Canvas 解码后按目标尺寸用 pica 重采样，导出 JPG / PNG / WebP / AVIF / GIF / BMP / TIFF / ICO |
| 图片水印 | 文字或图片水印，按图片宽度百分比定尺寸；支持十二个固定位置、居中、多位置与随机分布 |
| 图片调色 | 亮度、对比度、饱和度、鲜艳度、曝光、色相、噪点、色彩平衡、棕褐色、锐化、模糊；可自动分析参数 |
| 常用尺寸 | 头像、朋友圈、小红书、微博、抖音、公众号封面等预设，支持裁剪填充（cover）与完整显示（contain） |
| 本地抠图 | 按背景色去除相近像素，颜色容差与边缘羽化可调，输出透明 PNG |
| AI 主体抠图 | U2NetP 生成显著性蒙版，阈值与羽化可调，输出透明 PNG |
| 证件照制作 | 复用 U2NetP 抠图，按毫米规格换算 300 DPI 像素尺寸，支持换底色、缩放与位置微调 |
| AI 高清放大 | Swin2SR 2× 超分，按 192 像素分块推理并融合接缝，长边上限 1024 |
| 自由裁剪 | cropperjs 任意比例裁剪，支持旋转与水平 / 垂直翻转后重编码 |
| 隐私打码 | exifr 读取 EXIF / GPS，区域马赛克或模糊后重编码并清除元数据 |
| 图片拼接 | 多图横向或纵向拼接，可调间距与背景色，超限时等比缩小 |
| 图片修复 | 降噪 → 白平衡 → 色调 → 锐化的经典修复，可选叠加 AI 人脸重建 |
| 图片转 GIF | 多张图片按顺序合成动图，统一宽度后逐帧量化编码，可调帧间隔、宽度、背景色、颜色数与循环 |
| GIF 裁剪 | 按画面区域逐帧裁剪并重新编码，保留透明通道与帧延时 |
| SVG 转 PNG | 读取 SVG 固有尺寸或 viewBox，按目标宽高栅格化为 PNG |
| 九宫格切图 | 按 3 × 3 在原图分辨率下切片，支持单张或打包下载 |
| 画笔局部消除 | 画笔涂抹 / 橡皮擦遮罩，Web Worker 内运行 Telea 快速行进修复，支持缩放平移、撤销重做与对比原图 |
| 长图切分 | 按固定高度、等分份数或预览图拖拽水平分割线切片，保持原图分辨率，支持单张或打包 ZIP 下载 |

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
- AI 主体抠图对 U2NetP 输出蒙版应用阈值与羽化，适合人物、商品、宠物等主体；模型首次使用下载约 4.4MB。
- 证件照制作先以 U2NetP 得到透明人像，再按蒙版外接框自动构图；提供一寸、小一寸、大一寸、二寸、小二寸与自定义毫米规格，像素按 300 DPI 换算，可换白 / 蓝 / 红 / 自定义底色并微调缩放与位置。
- 拼接以首图方向为基准，其余图片等比缩放对齐；画布超限时按最长边与总面积等比缩小。
- 九宫格按原图分辨率裁剪对应区域，不应用旋转、缩放、水印等参数，便于平台九宫格发布。

## AI 超分、裁剪与隐私

- AI 放大使用 Swin2SR 2× 模型，将输入按 192 像素分块、16 像素重叠推理，再按权重融合接缝；长边超过 1024 像素时需先缩小。
- 自由裁剪在 cropperjs 中完成框选、旋转与翻转，导出时按 90° 步进换算画布尺寸，并重新编码为 PNG / JPG / WebP。
- 隐私打码读取 EXIF 后可查看相机、镜头、拍摄时间与 GPS；区域处理使用马赛克或高斯模糊，导出会重新编码并移除全部元数据。

## 画笔局部消除与长图切分

- **画笔局部消除**：画布支持滚轮以指针为中心缩放（最高约 16 倍）、按钮缩放与适应窗口，按住空格或使用「移动」工具拖拽平移。画笔大小 2~240 px，支持画笔与橡皮擦（按像素胶囊形状写入 / 清除遮罩）；遮罩与每次已应用的修复操作共用撤销 / 重做栈，受条目数与内存预算限制。
- 按住「对比原图」可随时查看未修改的原图，松开恢复当前编辑状态。
- 修复算法为 Telea 快速行进法：先以已知区域为边界，通过最小堆按到达时间 T 向掩码内部推进并求解程函方程 |∇T| = 1；每个掩码像素取样半径内（2~10 px）已确定像素，按方向项 |(p−q)·∇T|/|p−q|、距离项 1/|p−q|² 与时间差项 1/(1+|T(p)−T(q)|) 加权平均颜色，再写入像素并继续扩散。相比模糊或马赛克，修复结果沿边界方向延拓周围纹理与渐变，更适合去除文字、水印、路人等局部杂物。
- 修复在 Web Worker 中执行，传输像素与掩码副本，主线程绘图、缩放与平移保持流畅；处理中显示进度并支持取消（终止 Worker）。单次输入长边超过 4096 px 时先等比缩小再处理，并在界面提示实际处理尺寸。
- 输出支持 PNG（无损）、JPG（白底）与 WebP，JPG / WebP 可调质量 50%~100%。
- **长图切分**：固定高度模式每隔设定像素切一刀，最后一段保留余数；等分份数模式按累计取整生成分割线，保证各段高度之和等于原图高度且无空段；手动分割模式在预览图上点击添加分割线、拖动分割线调整位置、点击 × 移除，也可清空全部。
- 分割线统一取整、排序、去重，仅保留严格位于 (0, 高度) 内的位置；最多切分 200 段，避免极端参数生成过多预览节点与导出任务。
- 切分直接在原图分辨率下按分段矩形裁切（`drawImage` 不缩放、关闭平滑），保持原图宽度与像素；输出 PNG / JPG / WebP，JPG 使用白色背景。支持逐段单独下载与全部打包为 ZIP；单段或原图任一边超过 16384 px 时提示增加分割线。

## 处理顺序

1. 旋转与缩放（或常用尺寸画框、九宫格切片）
2. 经典修复
3. AI 人脸修复
4. 本地抠图
5. 调色
6. 水印
7. 编码导出

## GIF

- 图片转 GIF 统一到最大宽度（上限 1200 像素），各帧垂直居中，调色板可选 64 / 128 / 256 色，帧间隔最小 20 毫秒。
- GIF 裁剪保留逐帧 disposal 处理，避免透明区域残影；输出宽度上限 4096 像素。
- GIF 裁剪最多处理 600 帧，超出会提示并停止。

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
| `public/models/u2netp.onnx` | 约 4.4MB | 主体分割 |
| `public/models/swin2sr/model_fp16.onnx` | 约 32MB | Swin2SR 2× 超分（WebGPU） |
| `public/models/swin2sr/model_quantized.onnx` | 约 21MB | Swin2SR 2× 超分（WASM 回退） |
| `public/ort-image/ort.webgpu.min.mjs` | 约 200KB | ONNX Runtime Web 入口 |
| `public/ort-image/ort-wasm-simd-threaded.jsep.wasm` | 29.5MB | WebGPU / WASM 运行时 |

人脸修复首次启用需下载约 200MB，主体抠图约 4.4MB，高清放大约 21~32MB；下载完成后写入浏览器缓存，之后可离线使用。

## 模型加载

- 模型文件与 ONNX Runtime 不随应用预缓存，首次启用 AI 时按需下载，完成后写入 Cache Storage，之后可离线使用。
- 下载顺序：同源 `models/` 目录，其次公共镜像 `hf-mirror.com`，最后 `huggingface.co`。
- ONNX Runtime 的 JS / WASM 文件位于 `public/ort-image/`，随页面静态资源一同提供。

## 依赖与限制

- 图片全程在浏览器本地处理，不会上传；AI 功能只下载模型文件。
- AI 模型与运行时不会进入 PWA 预缓存，安装包体积保持轻量；首次使用 AI 时才按需下载并缓存。
- 超大图片会按最长边与总像素上限自动缩小，输出分辨率可能低于原图。
- 抠图基于颜色距离，背景与主体颜色接近时需要调低容差并配合羽化。
- HEIC 解码后统一转为 JPEG，HEIC 的透明通道与部分元数据不会保留。
- 实际可用编码取决于浏览器对 Canvas 与 WASM 的支持，推荐 Chrome / Edge。

## 相关文件

- `src/utils/image.ts`：解码、缩放、修复、抠图、调色、水印、拼接、GIF 合成与导出
- `src/utils/watermark.ts`：文字水印绘制
- `src/utils/presets.ts`：常用尺寸预设
- `src/utils/svg.ts`：SVG 解析与栅格化
- `src/utils/gifCrop.ts`：GIF 探测与逐帧裁剪
- `src/utils/aiFaceRestore.ts`：AI 人脸修复调度
- `src/utils/aiCutout.ts`、`src/workers/aiCutout.worker.ts`：AI 主体抠图调度与推理 Worker
- `src/utils/aiUpscale.ts`、`src/workers/aiUpscale.worker.ts`：AI 放大调度、分块推理与接缝融合
- `src/utils/imageProcessing.ts`：自由裁剪与隐私打码
- `src/utils/inpaint.ts`、`src/utils/brushMask.ts`、`src/utils/editHistory.ts`：Telea 修复算法、遮罩笔迹绘制与撤销 / 重做快照栈
- `src/utils/inpaintClient.ts`、`src/workers/inpaint.worker.ts`、`src/types/inpaint.ts`：局部消除 Worker 调度与消息协议
- `src/utils/longImageSplit.ts`：长图分割线生成、规范化、分段与文件命名
- `src/utils/__tests__/inpaint.spec.ts`、`src/utils/__tests__/longImageSplit.spec.ts`：修复算法、遮罩笔迹、历史栈与切分逻辑单测
- `src/components/ImagePreview.vue`、`ImageSettings.vue`：图片处理界面
- `src/components/WatermarkSettings.vue`、`ColorSettings.vue`、`PresetSettings.vue`、`CutoutSettings.vue`、`StitchSettings.vue`、`GifSettings.vue`、`GridSettings.vue`：各工具设置面板
- `src/components/GifTool.vue`、`GifCropTool.vue`、`SvgToPngTool.vue`、`StitchTool.vue`、`AiCutoutTool.vue`、`IdPhotoTool.vue`、`AiUpscaleTool.vue`、`ImageCropTool.vue`、`ImagePrivacyTool.vue`、`InpaintTool.vue`、`LongImageSplitTool.vue`：独立工具界面
- `scripts/copy-ort.mjs`、`scripts/fetch-models.mjs`：运行时与模型准备
