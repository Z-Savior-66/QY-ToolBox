# 视频解析

视频解析用于解析抖音、快手、B 站、小红书、微博等平台的分享链接，提取无水印视频、音频、封面与图集，并支持直链媒体下载。

除这一模块外，工具箱的媒体处理均在浏览器本地完成。浏览器无法绕过平台的跨域限制与风控校验，因此视频解析有两种运行方式：

- **本机版**：在本机运行 Node 服务与解析引擎，支持全部平台，可使用登录 Cookie。
- **线上版**：通过部署在 Cloudflare Workers 的解析服务解析抖音、快手、B 站、小红书、微博的公开内容与直链媒体，不接收 Cookie。

线上版是否出现在页面中，由构建变量 `VITE_EXTRACT_SERVICE_URL` 决定；未配置时，线上页面的视频解析分组仍显示「敬请期待」并禁用。

## 工作方式

### 本机版

```text
浏览器（清砚工具箱页面）
        │  127.0.0.1:3219
        ▼
Node 本地服务（本仓库 scripts/extract-service.mjs）
        │  127.0.0.1:18790（随机可用端口）
        ▼
parse-video 解析引擎（本机可执行文件）
        │
        ▼
各平台公开页面
```

- 解析请求、Cookie 与下载内容只在本机与平台之间传递，不经过第三方服务器。
- 媒体地址由本地服务转换为带时效的令牌链接，页面通过本地服务下载，避免浏览器的跨域限制。
- 解析结果仅保存在当前页面内存中，刷新页面即清除；不会写入浏览器存储。

### 线上版

```text
浏览器（GitHub Pages 页面）
        │  HTTPS
        ▼
Cloudflare Worker（worker/）
        │
        ▼
各平台公开页面 / 媒体 CDN
```

- Worker 按链接域名分发到各平台解析器，解析公开内容后返回视频、封面与图集信息。
- 媒体通过带 HMAC 签名的临时地址由 Worker 中转，签名两小时后过期；媒体代理只放行各平台 CDN 与公网直链媒体。
- Worker 不接收用户 Cookie，不保存解析结果。
- 通用链接仅支持直链媒体（视频、音频、图片），不抓取任意网页，也不支持 HLS（m3u8）分片流。
- 链接与媒体请求会经过 Cloudflare 边缘节点；这是线上版与本机版的主要隐私差异。

## 本机版：安装与启动

首次使用需要安装解析引擎：

```bash
npm run extract:setup
```

脚本会从固定提交 `00e8e118c7c52e287b6b06858639ee86aab0579c` 下载 [wujunwei928/parse-video](https://github.com/wujunwei928/parse-video)（MIT）源码，应用本项目的兼容补丁，并构建单文件解析器：

- Windows：`D:\KFGJ\parse-video\parse-video.exe`（共享工具目录）
- 其他系统：`~/.qingyan-toolbox/parse-video/parse-video`

构建缓存与 Go 工具链同样位于共享目录，不写入项目仓库。需要重新构建时执行：

```bash
npm run extract:setup -- --force
```

开发时直接运行 `npm run dev`，会同时启动 Vite 与本地解析服务；若引擎尚未安装，则只提示并继续启动 Vite。

也可以单独启动解析服务：

```bash
npm run extract
```

适用于 `npm run preview`、本机单独打开的构建页面，或已经开着开发服务器的情况。保持该终端运行，再回到工具箱的「视频解析」页面。页面右上角显示「解析服务已连接」即表示就绪。

## 线上版：部署 Worker

线上解析服务位于 `worker/`，使用 Cloudflare Workers。首次部署：

```bash
npx wrangler login
npx wrangler secret put MEDIA_SIGNING_KEY --config worker/wrangler.toml
npm run extract:worker:deploy
```

`MEDIA_SIGNING_KEY` 必须是至少 16 个字符的随机值，建议使用 32 字节随机数。未配置该密钥时，Worker 会拒绝解析和媒体代理请求。生成示例：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

部署完成后，把输出的 Worker 地址配置为前端构建变量：

```bash
VITE_EXTRACT_SERVICE_URL=https://<worker-name>.<subdomain>.workers.dev npm run build
```

GitHub Pages 工作流会读取仓库变量 `VITE_EXTRACT_SERVICE_URL`。在 GitHub 仓库的 **Settings → Secrets and variables → Actions → Variables** 中添加该变量后，重新推送或手动运行工作流即可。变量留空时，线上版继续显示「敬请期待」。

本地调试 Worker：

```bash
cp worker/.dev.vars.example worker/.dev.vars
# 编辑 worker/.dev.vars，填入随机 MEDIA_SIGNING_KEY
npm run extract:worker:dev
```

默认监听 `http://127.0.0.1:8787`。前端本地构建时可以指定：

```bash
VITE_EXTRACT_SERVICE_URL=http://127.0.0.1:8787 npm run dev
```

## 使用

1. 在侧边栏选择平台分组，或直接粘贴链接让服务自动识别。
2. 粘贴分享链接或完整分享文案，点击「解析视频」；也可按 `Ctrl + Enter`。
3. 在结果卡片中下载视频、音频、封面，复制直链，或打包下载图集。
4. 可同时保留多条解析结果，点击结果右上角的删除按钮或「清空结果」清理。各提取项的结果独立保存，切换平台时不会混在一起。

平台短链与手机版链接会由解析服务自动展开，例如 `xhslink.com`、`t.cn`、`v.kuaishou.com`；分享文案省略 `https://` 时也可以直接识别。

「通用链接提取」在本机版还支持引擎内置的其他平台（如西瓜视频、AcFun、腾讯视频等），也支持直链媒体；线上版只支持直链媒体：

- 视频：MP4、M4V、MOV、WebM、MKV、AVI、FLV
- 音频：MP3、M4A、AAC、WAV、FLAC、OGG
- 图片：JPG、PNG、WebP、GIF、AVIF、BMP

没有扩展名的直链会通过响应类型自动探测；HLS（`.m3u8`）等分片流暂不支持。

## 登录 Cookie

本机版对以下情况支持自行配置 Cookie：

| 平台 | 场景 |
| --- | --- |
| 抖音 | 分享页无法访问，或作品仅登录后可见时 |
| 小红书 | 部分笔记仅登录后可见，未登录会被重定向到登录页 |
| 微博 | 仅访问受限内容时需要，公开视频通常不需要 |

页面不提供 Cookie 输入。需要时编辑本机配置文件后重新启动服务：

- Windows：`%APPDATA%\qingyan-toolbox\extract-config.json`
- macOS：`~/Library/Application Support/qingyan-toolbox/extract-config.json`
- Linux：`$XDG_CONFIG_HOME/qingyan-toolbox/extract-config.json`（默认 `~/.config`）

```json
{
  "douyinCookie": "",
  "redbookCookie": "",
  "weiboCookie": ""
}
```

将浏览器请求头中的完整 Cookie 填入对应字段。配置文件权限为 `0600`，Cookie 不会上传。Cookie 会过期，解析失败时可重新从浏览器复制并再次启动服务。

线上 Worker 不读取、不转发、也不保存任何用户 Cookie；需要登录的内容请使用本机版。

## 本机服务配置

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `QINGYAN_EXTRACT_HOST` | `127.0.0.1` | 服务监听地址 |
| `QINGYAN_EXTRACT_PORT` | `3219` | 本地服务端口 |
| `QINGYAN_EXTRACT_INTERNAL_PORT` | `18790` | 解析引擎起始端口，被占用时自动递增 |
| `QINGYAN_EXTRACT_BIN` | 自动查找 | 指定解析引擎可执行文件 |
| `QINGYAN_EXTRACT_CONFIG` | 见上文 | 指定配置文件路径 |
| `QINGYAN_EXTRACT_ORIGINS` | 空 | 额外允许的页面来源，逗号分隔 |
| `QINGYAN_SHARED_ROOT` | Windows 为 `D:\KFGJ` | 共享工具与缓存目录 |

本机页面默认连接 `http://127.0.0.1:3219`。修改服务端口后，还需在浏览器中把 localStorage 的 `qingyan-toolbox:extract-service-url` 设为相同地址。

服务默认只允许 `localhost`、`127.0.0.1` 与 `[::1]` 来源访问。如果将来需要在其他域名使用本机解析服务，需要通过 `QINGYAN_EXTRACT_ORIGINS` 添加来源，例如：

```bash
QINGYAN_EXTRACT_ORIGINS=https://tools.example.com npm run extract
```

如果使用 Clash、Surge 等工具的 Fake-IP 模式，服务会启用上游补丁允许 `198.18.0.0/15` 网段；无需额外配置。

## 隐私说明

- 本机版：链接只发送给对应平台，不经过任何第三方解析站点；媒体通过本机服务中转下载；服务只监听回环地址。
- 线上版：链接与媒体请求经过 Cloudflare Worker；Worker 不接收 Cookie，不保存解析结果。媒体签名地址两小时后过期，媒体代理只放行各平台 CDN 与公网直链媒体。
- 除平台本身的风控与登录校验外，本项目不上报任何统计或使用数据。

## 已知限制

- 登录可见、付费或已删除的内容可能无法解析。
- 小红书部分笔记仅允许登录用户或特定地区访问，匿名请求会返回安全限制页。
- 平台接口与页面结构变化可能导致某平台暂时失效，需要更新解析引擎或 Worker。
- 抖音、小红书的风控较严格，必要时需要在本机版配置 Cookie。
- 线上版支持各平台公开内容，但 Cloudflare 出口 IP 可能触发平台风控；失败时可换用本机版。
- 线上通用链接只接受直链媒体，不支持网页抓取与 HLS（m3u8）分片流。
- 直链下载需要平台允许当前网络访问；返回 403 时通常是平台防盗链或 Cookie 失效。
- 图集打包在浏览器内存中完成，图片数量很大时会占用较多内存。
- 短时间大量解析可能触发平台或 Worker 限流，请稍后重试。

## 常见问题

**页面显示「解析服务未连接」**

本机版确认 `npm run dev` 或 `npm run extract` 的终端仍在运行；线上版确认 Worker 已部署，且构建变量 `VITE_EXTRACT_SERVICE_URL` 指向正确的 Worker 地址。

**提示「未找到解析引擎」**

先运行 `npm run extract:setup` 完成一次性安装；如仍失败，查看终端中的 Go 构建输出。

**线上版通用链接提示「仅支持直链媒体」**

线上版不抓取任意网页，通用链接只接受视频、音频、图片直链（MP4、MP3、JPG 等）；HLS（m3u8）分片流暂不支持。其他平台页面请使用对应平台分组或本机版。

**抖音提示分享链接已失效**

短链在抖音中已被重定向到首页，通常是链接过期、作品被删除或设为私密。请在抖音中重新复制分享链接后重试；本机版仍失败时可补充 `douyinCookie`。

**小红书解析失败，提示登录或页面结构异常**

优先在手机 App 内使用「分享 → 复制链接」获取 `xhslink.com` 短链。网页分享链接中的 `xsec_token` 有时效和会话限制，过期或跨网络访问时会提示「当前笔记暂时无法浏览」「当前网络存在风险」。

若链接在浏览器中能正常打开，但工具箱仍失败，可切换网络或代理节点后重试，或复制浏览器请求头中的完整 Cookie，写入配置文件的 `redbookCookie` 字段，然后重新启动服务。

**视频下载返回 403**

通常是平台防盗链或 Cookie 过期。重新解析获取新的媒体地址；仍失败时补充对应平台 Cookie，或改用本机版。

**端口被占用**

关闭占用 `3219` 端口的进程；或通过 `QINGYAN_EXTRACT_PORT` 修改服务端口，并按上文说明同步页面的服务地址。

## 上游与许可

解析引擎基于 [wujunwei928/parse-video](https://github.com/wujunwei928/parse-video)，MIT License。本项目的补丁文件位于 `scripts/extract/patches/`，许可证随补丁一同保留。解析引擎是独立的本机进程，仅在运行视频解析时启动。

线上解析的思路参考 [pwh-pwh/douyinVd](https://github.com/pwh-pwh/douyinVd)（MIT License），Worker 代码位于 `worker/`。该项目同样支持 Deno Deploy、Vercel 与 Docker 部署，本项目只保留 Cloudflare Workers 适配。
