# 加密工具

加密与编码工具全部在浏览器本地完成，不上传文件，不联网。SHA-1 / SHA-256 / SHA-512 与 AES 基于 **Web Crypto**，SHA3-256 与 BLAKE3 使用 **@noble/hashes**，MD5 / MD2 为本地实现，Base64、URL 与 UTF-8 编解码为纯前端处理。

## 功能与实现

| 功能 | 实现方式 |
| --- | --- |
| MD5 | 本地实现，输出 32 位十六进制或 Base64 |
| SHA-1 | Web Crypto `SHA-1`，支持文本与文件，可输出十六进制或 Base64 |
| SHA-256 | Web Crypto `SHA-256`，支持文本与文件 |
| SHA-512 | Web Crypto `SHA-512`，支持文本与文件 |
| SHA3-256 | @noble/hashes `sha3_256`，支持文本与文件 |
| BLAKE3 | @noble/hashes `blake3`，支持文本与文件 |
| MD2 | 本地实现，输出 32 位十六进制或 Base64 |
| Base64 编码 | 文本或文件编码，支持 URL 安全字符与去除填充符 |
| Base64 解码 | 自动兼容 URL 安全字符与缺失填充，解码结果可下载为文件 |
| URL 编码 | 按组件或完整 URL 两种范围编码 |
| URL 解码 | 解码百分号编码，可将 `+` 视为空格 |
| UTF-8 编码 | 文本转为十六进制字节，可选大小写、分隔符与 `0x` 前缀 |
| UTF-8 解码 | 十六进制字节还原为文本，校验非法十六进制与非法 UTF-8 |
| AES 加解密 | 自有 `QY1:` 格式（AES-256-GCM）与 OpenSSL / crypto-js 兼容格式 |

## 摘要

- MD5 与 MD2 输出 32 位十六进制字符（或对应 Base64）；SHA-1 / SHA-256 / SHA-512、SHA3-256 与 BLAKE3 输出十六进制或 Base64。
- 摘要输入可选文本或文件，文本按 UTF-8 编码后计算；SHA3-256 与 BLAKE3 均为 256 位输出。
- SHA-1 已不推荐用于安全场景，界面会给出提示；完整性校验建议使用 SHA-256、SHA3-256 或 BLAKE3。
- SHA3-256 与 BLAKE3 按需动态加载 @noble/hashes，不增加首屏体积。

## Base64

- 编码可选择 URL 安全字符（`-` `_`）与去除填充符 `=`。
- 解码自动忽略空白、兼容 URL 安全字符与缺失填充；结果不是有效 UTF-8 时可下载原始字节。
- 支持直接导入文件进行编码，大文件在浏览器内存中处理。

## URL 与 UTF-8

- URL 编码范围分「组件」与「完整 URL」：组件会编码保留字符，完整 URL 保留协议与路径分隔符。
- URL 解码遇到无效的百分号编码会提示；勾选「将 + 视为空格」适配表单编码。
- UTF-8 编码可设置分隔符（空格、逗号、换行等）、大写与 `0x` 前缀，便于嵌入代码。
- UTF-8 解码接受带空白、逗号或 `0x` 前缀的字节串，非法片段与非法 UTF-8 分别提示。

## AES

- 加密输出 `QY1:` 前缀的自描述密文：AES-256-GCM，PBKDF2（SHA-256，210000 次迭代）派生密钥，盐 16 字节、IV 12 字节。
- 解密自动识别 `QY1:` 格式与 OpenSSL / crypto-js 的 AES-CBC 密文（`Salted__` 头，EVP_BytesToKey 派生）。
- 密码为空、格式非法、解密失败与结果非 UTF-8 分别给出提示；解密成功后标注识别到的格式。
- 忘记密码无法恢复，加密前请妥善保管。

## 相关文件

- `src/utils/security/hash.ts`：SHA 摘要与 MD5 / MD2（SHA3 / BLAKE3 在 `HashTool.vue` 中按需引入 @noble/hashes）
- `src/utils/security/encoding.ts`：十六进制、Base64 与 UTF-8 字节转换
- `src/utils/security/urlCodec.ts`：URL 编解码
- `src/utils/security/utf8.ts`：UTF-8 十六进制编解码
- `src/utils/security/aes.ts`：AES 加解密
- `src/utils/securityFeatures.ts`：侧边栏加密工具列表（14 项）
- `src/components/security/`：各加密工具界面组件（摘要类集中在 `HashTool.vue`）
- `src/components/SecurityTool.vue`：加密工具统一容器
