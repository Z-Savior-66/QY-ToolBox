# AI 人脸修复

「图片修复」里的 AI 人脸修复是可选功能，用于重建老照片中模糊或被噪声破坏的人脸。

## 方案

- **人脸检测**：YuNet 2023mar（MIT，约 233KB）
- **人脸重建**：GFPGAN v1.4 fp16（Apache-2.0，约 170MB）
- **推理运行时**：ONNX Runtime Web 1.31（MIT），优先 WebGPU，不可用时回退 WASM
- 推理在 Web Worker 中执行，处理大图时页面保持可交互
- 只重建检测到的人脸，背景仍由降噪、锐化、对比度等经典参数处理

模型来自 Hugging Face 的 `cgb/photo-restore-onnx`，是面向浏览器推理的 ONNX 版本。

## 模型与运行时体积

| 文件 | 体积 | 用途 |
| --- | --- | --- |
| `public/models/yunet_2023mar.onnx` | 233KB | 人脸检测与 5 点关键点 |
| `public/models/gfpgan_v1.4_fp16.onnx` | 170MB | 512×512 人脸重建 |
| `public/ort/ort.webgpu.min.mjs` | 约 200KB | ONNX Runtime Web 入口 |
| `public/ort/ort-wasm-simd-threaded.jsep.wasm` | 29.5MB | WebGPU / WASM 运行时 |

首次启用 AI 需要下载约 200MB，下载完成后写入浏览器缓存，之后可离线使用。

## 获取模型

推荐在部署前把模型放到自己的服务器：

```bash
npm run fetch-models
```

模型会下载到 `public/models/`（该目录默认不纳入 Git）。执行 `npm run build` 后会随 `dist/` 一起部署。

如果部署产物里没有模型，运行时依次尝试：

1. 同源 `/models/<文件名>`
2. `https://hf-mirror.com/cgb/photo-restore-onnx/resolve/main/<文件名>`
3. `https://huggingface.co/cgb/photo-restore-onnx/resolve/main/<文件名>`

成功下载后会写入 Cache Storage，后续不再重复下载。

如果模型放在其他 CDN / 对象存储，可在 `.env` 中配置：

```bash
VITE_AI_MODEL_BASE_URL=https://cdn.example.com/qingyan-models/
```

运行时优先尝试该地址，再回退到同源 `/models/` 和公共镜像。

ONNX Runtime 的 JS/WASM 文件由 `scripts/copy-ort.mjs` 在 `npm run dev` / `npm run build` 前自动复制到 `public/ort/`，并由 Service Worker 在首次使用时缓存。

## 使用说明

1. 打开「图片修复」，启用「AI 人脸修复」，等待模型下载/加载完成。
2. 添加图片并开始处理。处理时先执行经典修复，再检测并逐张重建人脸。
3. 单张图片最多处理 8 张人脸；尺寸过小或被遮挡的人脸会自动跳过。
4. AI 效果不出现在实时预览中，只作用于最终处理结果。

## 性能

- WebGPU 可用时，每张人脸通常约 1–3 秒，取决于显卡和驱动。
- 没有 WebGPU 时使用 WASM，速度明显更慢（每张人脸可能需要数秒到十几秒）。
- 模型加载（首次会话初始化）也需要数秒。

## 隐私与许可

- 图片全程在浏览器本地处理，不会上传；只有模型文件会被下载。
- GFPGAN v1.4 使用 Apache-2.0 许可，YuNet 使用 MIT 许可。
- 模型与运行时不会进入 PWA 预缓存，应用安装包体积保持轻量；首次使用 AI 时才按需下载并缓存。
