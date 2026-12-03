// 兼容 `node scripts/run-tests.mjs`（package.json 里的 test 命令与文档仍用这个入口）。
// 内容只有这一条再导出：本模块没有 default export，故 `export *` 足够。
// 待 package.json 与文档的引用改指 `.ts` 后可删除，本行是唯一标记。
export * from './run-tests.ts';
