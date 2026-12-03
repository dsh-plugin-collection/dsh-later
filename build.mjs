// 兼容 `node build.mjs`（package.json 的 build/deploy 与文档仍用这个入口）。
// 内容只有这一条再导出：本模块没有导出面（它是带副作用的顶层脚本），
// `export *` 会触发它的顶层执行——正是我们要的。
// 待 package.json 与文档的引用改指 `.ts` 后可删除，本行是唯一标记。
export * from './build.ts';
