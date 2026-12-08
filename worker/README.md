# 视频解析 Worker

线上版视频解析服务，部署在 Cloudflare Workers。支持抖音、快手、B 站、小红书、微博的公开内容，以及直链媒体（视频、音频、图片）。不接收用户 Cookie。

## 能力

- `GET /health`：供工具箱检测服务状态。
- `POST /parse`：请求体 `{ "url": "分享链接或分享文案" }`，按域名自动识别平台，返回与本地服务一致的 `ExtractResult`。
- `POST /feedback`：请求体 `{ "message": "建议内容", "locale": "zh", "page": "页面地址", "contact": "选填邮箱" }`，通过 Resend 转发到维护者邮箱；填写联系邮箱时会写入 `Reply-To`，便于直接回复。
- `GET /media/<token>`：带 HMAC 签名的媒体预览地址，支持 `Range`。
- `GET /download/<token>`：带签名的媒体下载地址。

媒体地址两小时后过期，需要重新解析。签名密钥通过 Worker Secret 提供，不写入仓库。媒体代理只放行各平台 CDN 与公网直链媒体。

## 本地开发

```bash
cp worker/.dev.vars.example worker/.dev.vars
# 编辑 worker/.dev.vars，填入随机 MEDIA_SIGNING_KEY
npm run extract:worker:dev
```

默认监听 `http://127.0.0.1:8787`。可直接访问：

```bash
curl http://127.0.0.1:8787/health
curl -X POST http://127.0.0.1:8787/parse \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.bilibili.com/video/BV1GJ411x7h7"}'
```

## 部署

首次部署前登录 Cloudflare：

```bash
npx wrangler login
npx wrangler secret put MEDIA_SIGNING_KEY --config worker/wrangler.toml
npm run extract:worker:deploy
```

`MEDIA_SIGNING_KEY` 建议使用至少 32 字节的随机值。部署完成后把 Worker 地址写入前端构建变量：

```bash
VITE_EXTRACT_SERVICE_URL=https://<worker-name>.<subdomain>.workers.dev npm run build
```

GitHub Pages 工作流从仓库变量 `VITE_EXTRACT_SERVICE_URL` 读取该地址；未配置时线上视频解析保持「敬请期待」。

### 反馈邮件

反馈接口使用 [Resend](https://resend.com/) 发送邮件。注册并创建 API Key 后写入 Worker Secret：

```bash
npx wrangler secret put RESEND_API_KEY --config worker/wrangler.toml
npx wrangler secret put FEEDBACK_TO --config worker/wrangler.toml
# 可选：使用已验证域名的发件地址；默认 onboarding@resend.dev
npx wrangler secret put FEEDBACK_FROM --config worker/wrangler.toml
```

未验证自有域名时，Resend 测试发件地址 `onboarding@resend.dev` 只能发送到 Resend 账号注册邮箱，因此 `FEEDBACK_TO` 需与注册邮箱一致。配置后重新部署 Worker；前端复用 `VITE_EXTRACT_SERVICE_URL`，无需额外变量。未配置时反馈弹窗自动回退到 GitHub Issue。

## 限制

- Cloudflare 出口 IP 可能触发平台风控，解析失败时先确认链接在浏览器中可公开访问。
- 仅支持公开内容；私密、登录可见、已删除内容无法解析。
- 小红书对匿名请求限制较严，失败时会提示限制访问或需要登录。
- 不提供 Cookie 配置；需要登录的内容无法解析。
- 通用链接仅支持直链媒体，不抓取任意网页，也不支持 HLS（m3u8）分片流。
- 媒体下载经由 Worker 中转，受 Cloudflare 免费套餐请求量与流量限制。
- 本项目仅用于个人学习与备份公开内容，请遵守平台服务条款与著作权规定。
