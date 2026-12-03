// 兼容 `import '../scripts/verify-across-kernels.mjs'` 的旧引用（测试与脚本内部）。
// 内容只有这一条再导出：全部脚本都没有 default export，故 `export *` 足够。
// 待所有 `../scripts/*.mjs` 引用改指 `.ts` 后可整批删除，本行是唯一标记。
export * from './verify-across-kernels.ts';
