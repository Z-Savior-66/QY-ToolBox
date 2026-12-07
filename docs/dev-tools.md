# 开发工具

开发工具全部在浏览器本地完成，不上传输入内容。JWT 解析使用 **jwt-decode**，UUID / ULID 基于 **Web Crypto** 与 **ulid**，HMAC 使用 **@noble/hashes**；YAML、XML、TOML 与 JSON 互转使用 **yaml**、**fast-xml-parser** 与 **smol-toml**；SQL 格式化使用 **sql-formatter**；Cron 解析使用 **cronstrue** 与 **cron-parser**；颜色转换使用 **culori**；URL 解析使用浏览器原生 `URL`。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| JWT 解析 | jwt-decode 解析载荷，Base64URL 解码头部，展示 `iat` / `nbf` / `exp` 并标记过期 |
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

- JWT 仅解码不校验签名，不能用于验证令牌真实性；`exp` 已过期时以红色标注。
- 正则默认补全 `g` 标志；零长度匹配会自动前移，避免死循环；达到 500 处时提示结果被截断。
- UUID v4 与 ULID 均由安全随机源生成，ULID 按时间有序，适合用作数据库主键。
- XML 转 JSON 时属性以 `@_` 前缀区分、文本内容使用 `#text`；反向转换需保持同样约定。
- SQL 格式化只调整排版，不校验语法；不支持的方言关键字会原样保留。
- Cron 支持标准 5 段表达式，暂不支持秒级 6 段与 `@daily` 等宏。
- 颜色输入接受 `#rgb`、`#rrggbb`、`rgb()`、`hsl()`、颜色名等 CSS 写法。
- URL 缺少协议时自动按 `https://` 解析，便于直接粘贴域名。

## 相关文件

- `src/utils/devTools.ts`：JWT、正则、UUID / ULID、HMAC、结构化转换、SQL、Cron、颜色与复制封装
- `src/utils/devFeatures.ts`：侧边栏开发工具列表（11 项）
- `src/utils/toolIndex.ts`：开发工具的搜索关键词
- `src/components/dev/JwtTool.vue`、`RegexTool.vue`、`UuidTool.vue`、`HmacTool.vue`、`StructuredConvertTool.vue`、`SqlFormatTool.vue`、`CronTool.vue`、`ColorTool.vue`、`UrlTool.vue`：各工具界面
- `src/components/dev/CopyButton.vue`：复制按钮
- `src/components/DevTool.vue`：开发工具统一容器
