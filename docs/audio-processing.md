# 音频处理

音频工具全部在浏览器本地完成，不上传文件。解码与混音基于 **Web Audio API**，重编码与格式转换基于 **Mediabunny + WebCodecs**，MP3 / AAC / FLAC 编码器通过 **@mediabunny** 按需注册；降噪使用 **RNNoise WASM** 与频谱减法，变调使用 **phase-vocoder**；响度测量使用 **@audio/loudness-lufs**，MP3 标签读写使用 **music-metadata-browser** 与 **browser-id3-writer**；语音转写使用 **transformers.js** 运行 Whisper。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| 格式转换 | Mediabunny 解码后重编码为 MP3、M4A、OGG、FLAC、WAV |
| 裁剪 | 按时间区间截取片段，支持 0~5 秒淡入淡出 |
| 合并 | 多段音频按顺序拼接，衔接处可做 0~3 秒等功率交叉淡入淡出 |
| 音量调整 | 增益 0~200%，可一键峰值标准化到约 -1 dBFS |
| 变速变调 | 相位声码器独立调整速度与音调，速度 0.5~2 倍，音调 ±12 半音 |
| 降噪 | 可选 RNNoise 或频谱降噪，强度 0~100% 混合原声 |
| 倒放 | 逐声道倒序采样后重新编码 |
| 压缩 | 降低码率与采样率以减小体积，支持预设档位 |
| 响度标准化 | `@audio/loudness-lufs` 测量综合响度，按目标 LUFS 计算增益并受峰值上限约束 |
| ID3 标签 | `music-metadata-browser` 读取标题 / 艺术家 / 专辑 / 年份 / 流派 / 封面，`browser-id3-writer` 写入 ID3v2 |
| 语音转文字 | Whisper Base 在 Worker 中推理，输出全文与分段时间戳，可导出 TXT / SRT |

## 格式与编码

- 输出格式：MP3、M4A（AAC）、OGG（Opus）、FLAC、WAV（PCM 16 位）。
- 有损格式（MP3 / M4A / OGG）使用比特率控制，可选 64 / 96 / 128 / 160 / 192 / 256 / 320 kbps。
- OGG 为 Opus 编码，采样率固定 48kHz；其余格式可选保持原始、32 / 44.1 / 48 kHz，声道可选保持原始、单声道、立体声。
- 实际可用编码取决于浏览器的 WebCodecs 支持，Chrome / Edge 支持较完整。

## 处理细节与限制

- 裁剪区间最短 0.1 秒；淡入淡出不超过片段长度的一半。
- 合并的交叉淡化时长不超过相邻两段音频各自的一半，避免短片段被完全覆盖。
- 音量标准化把峰值调整到约 -1 dBFS，不做动态范围压缩，因此不会改变整体起伏。
- 变速通过重采样实现时长变化；变调先做相位声码器移调再重采样，速度与音调互不干扰。
- 降噪默认使用频谱引擎，RNNoise 更适合人声与语音底噪；强度为混合比例，100% 为完整降噪结果。
- 压缩预设：强（64 kbps / 32 kHz）、标准（128 kbps / 44.1 kHz）、高（192 kbps / 48 kHz）。
- 响度标准化提供 -14（流媒体）、-16（播客）、-23（广播）LUFS 三档目标；增益受 0.98 峰值上限约束，避免削波，峰值受限时界面会提示实际增益。
- ID3 标签仅支持 MP3；免填字段不会写入，封面以 APIC 帧嵌入；写入后会重建标签，原标签中的其他帧以库的行为为准。
- 语音转写先将音频混为单声道并重采样到 16kHz；Whisper Base 模型约 77MB，首次使用下载后缓存，可离线运行。
- 所有处理在本机内存中完成，音频不上传服务器。

## 相关文件

- `src/utils/audio.ts`：音频解码、倒放、增益、合并、WAV 编码与波形绘制
- `src/utils/audioConvert.ts`：格式定义与 Mediabunny 转码管线
- `src/utils/audioEffects.ts`：变速变调与降噪
- `src/utils/audioTags.ts`：MP3 标签读取与写入
- `src/utils/transcribe.ts`、`src/workers/transcribe.worker.ts`：语音转写调度与 Whisper Worker
- `src/utils/audioFeatures.ts`：侧边栏音频工具列表（11 项）
- `src/components/AudioConvertTool.vue`、`AudioTrimTool.vue`、`AudioMergeTool.vue`、`AudioVolumeTool.vue`、`AudioSpeedPitchTool.vue`、`AudioDenoiseTool.vue`、`AudioReverseTool.vue`、`AudioCompressTool.vue`、`AudioLoudnessTool.vue`、`AudioTagsTool.vue`、`AudioTranscribeTool.vue`：各音频工具界面
- `src/components/AudioDropZone.vue`：音频上传区
