# 视频处理

视频工具全部在浏览器本地完成，不上传文件。核心基于 **Mediabunny + WebCodecs**，GIF 编码使用 **gifenc**，GIF 解码使用 **gifuct-js**。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| 格式转换 | Mediabunny `Conversion`，重新封装/编码为 MP4、WebM、MOV、MKV |
| 视频压缩 | 通过质量档位和输出分辨率控制码率，输出 MP4/WebM |
| 视频裁剪 | `Conversion` 的 `trim` 参数，精确到 0.05 秒 |
| 无损剪切 | `Conversion` 强制复制模式，剪切点自动对齐关键帧，不重新编码 |
| 无损合并 | `EncodedPacketSink` 读取原始编码包，按时间轴平移后写入 `EncodedVideoPacketSource` / `EncodedAudioPacketSource` |
| 提取音频 | 复用音频转换管线，支持 MP3、M4A、OGG、FLAC、WAV |
| 视频合并 | `CanvasSink` 逐帧解码，统一尺寸后通过 `VideoSampleSource` 重新编码；音频统一重采样为 48kHz 双声道并按时间轴补齐 |
| 视频抽帧 | `CanvasSink` 按时间间隔或目标数量解码，导出 JPG / PNG，可调宽度并打包下载 |
| 视频静音 | 复制视频轨、移除音频轨后重新封装，不重新编码画面 |
| 视频变速 | 按倍率重排画面时间戳，音频通过 `playbackRate` 同步变速，范围 0.25×~4× |
| 调整尺寸 | `Conversion` 的 `width` / `height` / `fit`，支持锁定比例 |
| 添加水印 | 逐帧解码后绘制文字水印，再重新编码；支持固定位置和随播放进度平滑随机移动 |
| 添加音频 | 视频轨直接复制，仅重编码音频；支持与原音频混合、分别调节音量、设置起始时间和循环填充 |
| 视频去水印 | 逐帧对预览中框选的水印区域应用模糊、马赛克或颜色填充，再重新编码 |
| 视频转 GIF | `CanvasSink` 按目标帧率抽帧，gifenc 量化并编码，最多 600 帧 |
| GIF 转视频 | gifuct-js 逐帧解码并按 disposal 合成画面，`VideoSampleSource` 按原始帧延时编码为 MP4 / WebM |
| 视频字幕烧录 | 解析 SRT / WebVTT，逐帧用 Canvas 绘制字幕后重编码；支持字号、颜色、描边、背景与位置 |
| 字幕时间轴编辑 | 解析 SRT / WebVTT / ASS，逐条编辑起止时间与正文，支持增删、拆分、合并、整体偏移、倍速缩放、样式与空白清理、查找替换，并导出为 SRT / VTT / ASS |

## 格式与编码

- 输入：MP4、MOV、WebM、MKV 等 Mediabunny 可解码格式
- 输出：MP4 / MOV（H.264 + AAC）、WebM（VP9/AV1 + Opus）、MKV（H.264/VP9/AV1 + Opus）
- 音频：AAC、Opus；音频转换另支持 MP3、FLAC、WAV
- 实际可用编码取决于浏览器的 WebCodecs 支持情况，Chrome / Edge 支持较完整

## 无损与重编码

- 无损剪切与合并只复制编码包，画质与原文件一致、速度接近磁盘读写；剪切点会扩展到最近的关键帧，成片可能比所选区间略长或略短。
- 无损合并要求所有片段的容器、视频编码与分辨率一致，音频编码、采样率与声道数一致，且每段开头必须是关键帧，否则提示改用重编码合并。
- 静音仅移除音频轨并复制视频轨；变速会重编码画面与音频，0.25×~4× 超出范围自动截断。
- 抽帧支持按间隔（秒）或按数量均匀取样，输出宽度可选原始、1920、1280 或 720 像素，多张结果可打包为 ZIP。

## 处理顺序与限制

- 视频帧处理和合并会重新编码视频与音频，耗时取决于视频长度、分辨率和设备性能
- 视频转 GIF 默认截取前 10 秒，避免生成过大的文件；可手动调整起止时间、帧率和宽度
- GIF 转视频最多处理 600 帧、输出时长上限 3 分钟；透明像素使用白 / 黑背景填充，输出尺寸取偶数以适配视频编码
- 字幕烧录会完整重编码视频并保留原声，字幕按原始时间轴逐帧绘制；实时预览与导出使用同一套 Canvas 排版。字幕文本优先按 UTF-8 解码，自动兼容带 BOM 的 UTF-16 与常见 GBK 编码
- 字幕时间轴编辑为纯本地文本处理，不上传文件；导入时自动识别 SRT / WebVTT / ASS，扩展名与内容不符时也会回退识别。解析只读取 ASS 的 Dialogue 事件，不保留原样式表，ASS 导出使用默认样式；整体提前越过 0 秒时条目保持原时长，倍速缩放按倍速压缩时间轴（2× 时长减半），导出前按开始时间排序
- 合并视频以第一个视频的宽高比为基准，其他视频按完整显示方式补黑边
- 无损剪切输出的容器跟随源文件（MP4 / MOV / WebM / MKV），编码无法装入时提示改用 MKV 或重编码
- 所有文件均在本机内存/Canvas 中处理，不上传服务器

## 相关文件

- `src/utils/video.ts`：探测、转换、合并、逐帧处理、抽帧、静音、变速、添加音频、GIF
- `src/utils/videoLossless.ts`：无损剪切与无损合并
- `src/utils/videoEffects.ts`：视频区域模糊、马赛克与颜色填充
- `src/utils/gifToVideo.ts`：GIF 解码、disposal 合成与视频编码
- `src/utils/subtitle.ts`：SRT / WebVTT 解析、字幕排版绘制与烧录
- `src/utils/subtitleEditor.ts`：SRT / WebVTT / ASS 解析、时间轴与文本编辑、格式化导出
- `src/components/VideoTool.vue`：格式转换、压缩、裁剪、合并、尺寸、水印、静音、变速等功能的统一界面
- `src/components/VideoLosslessTool.vue`：无损剪切与无损合并界面
- `src/components/VideoFramesTool.vue`：视频抽帧界面
- `src/components/GifToVideoTool.vue`：GIF 转视频界面
- `src/components/SubtitleTool.vue`：字幕烧录界面
- `src/components/SubtitleEditorTool.vue`：字幕时间轴编辑与格式互转界面
- `src/components/VideoDropZone.vue`：视频上传区
- `src/utils/videoFeatures.ts`：侧边栏视频工具列表（18 项）
