# 视频处理

视频工具全部在浏览器本地完成，不上传文件。核心基于 **Mediabunny + WebCodecs**，GIF 编码使用 **gifenc**。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| 格式转换 | Mediabunny `Conversion`，重新封装/编码为 MP4、WebM、MOV、MKV |
| 视频压缩 | 通过质量档位和输出分辨率控制码率，输出 MP4/WebM |
| 视频裁剪 | `Conversion` 的 `trim` 参数，精确到 0.05 秒 |
| 提取音频 | 复用音频转换管线，支持 MP3、M4A、OGG、FLAC、WAV |
| 视频合并 | `CanvasSink` 逐帧解码，统一尺寸后通过 `VideoSampleSource` 重新编码；音频统一重采样为 48kHz 双声道并按时间轴补齐 |
| 调整尺寸 | `Conversion` 的 `width` / `height` / `fit`，支持锁定比例 |
| 添加水印 | 逐帧解码后绘制文字水印，再重新编码；支持固定位置和随播放进度平滑随机移动 |
| 添加音频 | 视频轨直接复制，仅重编码音频；支持与原音频混合、分别调节音量、设置起始时间和循环填充 |
| 视频去水印 | 逐帧对预览中框选的水印区域应用模糊、马赛克或颜色填充，再重新编码 |
| 视频转 GIF | `CanvasSink` 按目标帧率抽帧，gifenc 量化并编码，最多 600 帧 |

## 格式与编码

- 输入：MP4、MOV、WebM、MKV 等 Mediabunny 可解码格式
- 输出：MP4 / MOV（H.264 + AAC）、WebM（VP9/AV1 + Opus）、MKV（H.264/VP9/AV1 + Opus）
- 音频：AAC、Opus；音频转换另支持 MP3、FLAC、WAV
- 实际可用编码取决于浏览器的 WebCodecs 支持情况，Chrome / Edge 支持较完整

## 处理顺序与限制

- 视频帧处理和合并会重新编码视频与音频，耗时取决于视频长度、分辨率和设备性能
- 视频转 GIF 默认截取前 10 秒，避免生成过大的文件；可手动调整起止时间、帧率和宽度
- 合并视频以第一个视频的宽高比为基准，其他视频按完整显示方式补黑边
- 所有文件均在本机内存/Canvas 中处理，不上传服务器

## 相关文件

- `src/utils/video.ts`：探测、转换、合并、逐帧处理、添加音频、GIF
- `src/utils/videoEffects.ts`：视频区域模糊、马赛克与颜色填充
- `src/components/VideoTool.vue`：10 个视频功能的统一界面
- `src/components/VideoDropZone.vue`：视频上传区
- `src/utils/videoFeatures.ts`：侧边栏视频工具列表
