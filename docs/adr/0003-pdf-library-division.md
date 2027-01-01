# PDF 处理按职责拆分给 pdfjs-dist、pdf-lib 与 qpdf WebAssembly

PDF 读取与渲染使用 pdfjs-dist，页面组装与内容写入使用 pdf-lib，结构优化、修复、格式转换与加解密使用 qpdf WebAssembly。三者各有不可替代的能力：pdf-lib 不能加密或修复损坏文件，qpdf 不提供页面内容编辑，pdfjs 只读不写。代价是同时加载三个库，qpdf WASM 还会进入 PWA 预缓存并增加首次安装体积。

## 备选方案

- **只用 pdf-lib**：无法实现压缩、解锁、加密与结构修复。
- **只用 qpdf**：无法合并页面、写水印、填表单或叠加 OCR 文字层。
