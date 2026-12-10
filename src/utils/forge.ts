let forgePromise: Promise<typeof import('node-forge')> | null = null

/** node-forge 是 CommonJS 包，Vite 预构建后实现通常挂在 default 导出上 */
export function loadForge(): Promise<typeof import('node-forge')> {
  return (forgePromise ??= import('node-forge').then((module) => {
    const resolved = (module as { pki?: unknown }).pki
      ? module
      : (module as unknown as { default?: typeof module }).default
    if (!resolved?.pki) throw new Error('FORGE_UNAVAILABLE')
    return resolved
  }))
}
