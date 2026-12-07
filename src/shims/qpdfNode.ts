/**
 * qpdf-wasm 内部保留 Node 分支，浏览器构建时替换这些 Node 专用依赖。
 * 正常 WASM 加载通过 fetch 完成，不会执行到此处。
 */
export function readFile(): never {
  throw new Error('qpdf-wasm 的 Node 文件读取在浏览器中不可用')
}

export function createRequire(): never {
  throw new Error('qpdf-wasm 的 Node 模块加载在浏览器中不可用')
}
