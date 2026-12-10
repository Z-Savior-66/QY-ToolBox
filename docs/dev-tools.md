# 开发工具

开发工具全部在浏览器本地完成，不上传输入内容。JWT 解析使用 **jwt-decode**，签发使用 **Web Crypto** 与 **node-forge**，UUID / ULID 基于 **Web Crypto** 与 **ulid**，HMAC 使用 **@noble/hashes**；YAML、XML、TOML 与 JSON 互转使用 **yaml**、**fast-xml-parser** 与 **smol-toml**；SQL 格式化使用 **sql-formatter**；Cron 解析使用 **cronstrue** 与 **cron-parser**；颜色转换与 WCAG 对比度使用 **culori**；cURL 使用 **shell-quote** 拆分参数后自行解析，HTTP 参考数据内置；URL 解析使用浏览器原生 `URL`。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| JWT 解析 | jwt-decode 解析载荷，Base64URL 解码头部，展示 `iat` / `nbf` / `exp` 并标记过期 |
| JWT 签发 | Web Crypto HMAC 与 node-forge RSA 签名，支持 HS256/384/512、RS256/384/512，可自动写入 `iat` 与过期时间 |
| JSON 转代码 | 解析 JSON 示例并合并数组元素字段，生成 TypeScript 接口或 Go 结构体；Go 可选指针与 `omitempty` |
| 图片 Base64 | 读取图片并生成 Base64 / Data URL，支持反向解析、预览与下载 |
| 颜色对比度 | 按 WCAG 相对亮度公式计算对比度，给出 AA / AAA 通过情况与文字可读性预览 |
| cURL 转代码 | 自实现 curl 参数解析，支持 `-X`、`-H`、`-d`、`-F`、`-u`、`-b`、`--data-urlencode`、`--url`，生成 JS / Python / Go / PHP 代码 |
| HTTP 参考 | 内置 HTTP 状态码、请求方法与 MIME 类型数据，支持搜索、分类与安全 / 幂等标记 |
| 正则测试 | `RegExp` 强制全局匹配，最多返回 500 处，展示位置、匹配文本与捕获组 |
| UUID / ULID | `crypto.randomUUID()` 生成 UUID v4（不支持时手动构造），ulid 生成 26 位 ULID，可批量生成 1 / 5 / 10 个 |
| HMAC 签名 | @noble/hashes 计算 HMAC-SHA1 / SHA-256 / SHA-512，输出十六进制与 Base64 |
| YAML ↔ JSON | yaml 解析与序列化，双向转换 |
| XML ↔ JSON | fast-xml-parser 解析，属性前缀 `@_`、文本节点 `#text`，保留属性与类型推断 |
| TOML ↔ JSON | smol-toml 解析与序列化，双向转换 |
| SQL 格式化 | sql-formatter 按 SQL / MySQL / PostgreSQL / SQLite / Transact-SQL 方言格式化，关键字大写、缩进 2 空格 |
| Cron 解析 | cronstrue 生成中英文描述，cron-parser 计算未来 5 次执行时间 |
| 颜色转换 | culori 解析任意 CSS 颜色，输出 HEX / RGB / HSL，带透明度时输出 8 位 HEX |
| URL 解析 | 原生 `URL` 拆出 origin、protocol、host、port、pathname、hash，并逐项列出查询参数 |

## 使用说明

- JWT 解析不校验签名，不能用于验证令牌真实性；`exp` 已过期时以红色标注。签发使用本地密钥完成，可选择 HMAC 或 RSA 算法，密钥不会离开浏览器。
- 正则默认补全 `g` 标志；零长度匹配会自动前移，避免死循环；达到 500 处时提示结果被截断。
- UUID v4 与 ULID 均由安全随机源生成，ULID 按时间有序，适合用作数据库主键。
- XML 转 JSON 时属性以 `@_` 前缀区分、文本内容使用 `#text`；反向转换需保持同样约定。
- SQL 格式化只调整排版，不校验语法；不支持的方言关键字会原样保留。
- Cron 支持标准 5 段表达式，暂不支持秒级 6 段与 `@daily` 等宏。
- 颜色输入接受 `#rgb`、`#rrggbb`、`rgb()`、`hsl()`、颜色名等 CSS 写法。
- URL 缺少协议时自动按 `https://` 解析，便于直接粘贴域名。

## 代码生成与参考

- JSON 转 TypeScript / Go 会遍历所有数组元素并合并字段，缺失字段在 TypeScript 中标记为可选、在 Go 中通过指针表达；嵌套对象递归生成命名类型，键名自动转为合法标识符。
- 图片 Base64 支持 JPG、PNG、WebP、GIF、BMP、SVG 等浏览器可读格式，输出标准 Base64 与 Data URL，可反向解析 Data URL 并下载原图。
- 颜色对比度按 WCAG 2.x 相对亮度计算，分别给出普通文字与大号文字的 AA / AAA 结论，并展示前景 / 背景预览。
- cURL 转代码不执行请求，仅解析命令参数；支持常见请求头、表单、JSON、Basic Auth、Cookie 与 URL 编码参数，生成代码可直接复制使用。
- HTTP 参考内置状态码、方法与常见 MIME 类型，数据随应用打包，离线可用；状态码标注安全方法与幂等性。

## 相关文件

- `src/utils/devTools.ts`：JWT 解析与签发、正则、UUID / ULID、HMAC、结构化转换、SQL、Cron、颜色与复制封装
- `src/utils/dev/jsonCode.ts`：JSON 转 TypeScript / Go
- `src/utils/dev/curl.ts`：cURL 命令解析与代码生成
- `src/utils/dev/colorContrast.ts`：WCAG 对比度计算
- `src/utils/dev/httpReference.ts`：HTTP 状态码、方法与 MIME 数据
- `src/utils/devFeatures.ts`：侧边栏开发工具列表（16 项）
- `src/utils/toolIndex.ts`：开发工具的搜索关键词
- `src/components/dev/JwtTool.vue`、`RegexTool.vue`、`UuidTool.vue`、`HmacTool.vue`、`StructuredConvertTool.vue`、`SqlFormatTool.vue`、`CronTool.vue`、`ColorTool.vue`、`UrlTool.vue`、`JsonToCodeTool.vue`、`ColorContrastTool.vue`、`CurlTool.vue`、`HttpRefTool.vue`、`ImageBase64Tool.vue`：各工具界面
- `src/components/dev/CopyButton.vue`：复制按钮
- `src/components/DevTool.vue`：开发工具统一容器
