# 加密工具

加密与编码工具全部在浏览器本地完成，不上传文件，不联网。SHA-1 / SHA-256 / SHA-512 与 AES 基于 **Web Crypto**，SHA3-256 与 BLAKE3 使用 **@noble/hashes**，MD5 / MD2 为本地实现，Base64、URL 与 UTF-8 编解码为纯前端处理；GBK / Big5 等字符集使用 **gbk.js**，RSA 使用 **node-forge**；HTML 实体编解码使用 **entities**，Unicode 转义为本地实现。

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
| 文本编码转换 | UTF-8 / GBK / GB18030 / Big5 / Shift_JIS / EUC-KR / UTF-16 与 Hex / Base64 / Percent 字节格式互转 |
| Unicode 转义编码 | 本地实现，文本转为 `\uXXXX` 或 `\u{XXXXX}`，可设转义范围、写法与大小写 |
| Unicode 转义解码 | 解析 `\uXXXX` / `\u{XXXXX}` 转义并还原文本，定位非法转义的类型与位置 |
| HTML 实体编码 | 转为命名、十进制或十六进制实体，可只编码 HTML 特殊字符 |
| HTML 实体解码 | entities 解析命名实体与十进制、十六进制数字实体 |
| RSA 加解密 | node-forge 生成 1024–4096 位密钥，OAEP SHA-256 或 PKCS#1 v1.5 加解密，PEM 导入导出 |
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

## 字符集与 RSA

- 文本编码转换支持 UTF-8、GBK、GB18030、Big5、Shift_JIS、EUC-KR、UTF-16LE / BE 与 Windows-1252；编码支持 Hex、Base64、Percent 三种字节表示，GBK 等字符集无法表示的字符会提示有损。
- 解码按严格模式校验字节序列，非法字节不会替换为乱码字符；结果可复制或下载。
- RSA 密钥默认 2048 位，可选 1024 / 3072 / 4096 位；OAEP 使用 SHA-256，PKCS#1 v1.5 与常见工具兼容。
- RSA 加密前按密钥长度计算明文上限，超长会提示；私钥用于解密、公钥用于加密，PEM 文本可直接粘贴或复制。密钥生成与加解密均在本地完成。
- UTF-8 编码可设置分隔符（空格、逗号、换行等）、大写与 `0x` 前缀，便于嵌入代码。
- UTF-8 解码接受带空白、逗号或 `0x` 前缀的字节串，非法片段与非法 UTF-8 分别提示。

## AES

- 加密输出 `QY1:` 前缀的自描述密文：AES-256-GCM，PBKDF2（SHA-256，210000 次迭代）派生密钥，盐 16 字节、IV 12 字节。
- 解密自动识别 `QY1:` 格式与 OpenSSL / crypto-js 的 AES-CBC 密文（`Salted__` 头，EVP_BytesToKey 派生）。
- 密码为空、格式非法、解密失败与结果非 UTF-8 分别给出提示；解密成功后标注识别到的格式。
- 忘记密码无法恢复，加密前请妥善保管。

## Unicode 转义与 HTML 实体

- Unicode 转义默认只编码非 ASCII 字符，可选「非 ASCII 与控制字符」或全部字符；`\uXXXX` 写法下增补平面字符输出为 UTF-16 代理对，`\u{XXXXX}` 写法按码点输出且不补零。
- 解码支持 `\uXXXX`、`\u{XXXXX}` 与 `\\`，其余反斜杠序列原样保留；遇到位数不足、非法十六进制、超出 `U+10FFFF` 或代理项码点时会提示错误类型与位置。
- HTML 实体编码支持命名、十进制（`&#169;`）与十六进制（`&#xA9;`）三种格式，十六进制可切换大小写；命名格式下没有命名实体的字符回退为十进制。
- 勾选「仅特殊字符」时只编码 `& < > " '`，保留中文等非 ASCII 字符原样。
- HTML 实体解码兼容命名实体、十进制与十六进制写法，部分命名实体缺少分号时也可识别；无法识别的片段原样保留。

## 相关文件

- `src/utils/security/hash.ts`：SHA 摘要与 MD5 / MD2（SHA3 / BLAKE3 在 `HashTool.vue` 中按需引入 @noble/hashes）
- `src/utils/security/encoding.ts`：十六进制、Base64 与 UTF-8 字节转换
- `src/utils/security/urlCodec.ts`：URL 编解码
- `src/utils/security/utf8.ts`：UTF-8 十六进制编解码
- `src/utils/security/aes.ts`：AES 加解密
- `src/utils/security/textEncoding.ts`：字符集与字节格式转换
- `src/utils/security/unicodeEscape.ts`：Unicode 转义编解码
- `src/utils/security/htmlEntities.ts`：HTML 实体编解码
- `src/utils/security/rsa.ts`：RSA 密钥生成与加解密
- `src/utils/forge.ts`：node-forge 按需加载与 CommonJS / ESM 兼容
- `src/utils/securityFeatures.ts`：侧边栏加密工具列表（18 项）
- `src/components/security/`：各加密工具界面组件（摘要类集中在 `HashTool.vue`，另含 `TextEncodingTool.vue`、`UnicodeEscapeTool.vue`、`HtmlEntityTool.vue`、`RsaTool.vue`）
- `src/components/SecurityTool.vue`：加密工具统一容器
