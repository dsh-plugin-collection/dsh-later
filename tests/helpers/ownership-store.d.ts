/**
 * 让测试侧 `import '../../lib/ownership-store.js'` 拿到类型的类型重定向。
 *
 * `lib/` 是 tsc 的产物目录，`declarationDir` 把 `.d.ts` 写到了 `lib/types/`，
 * 所以 `.js` 旁边没有声明文件，测试里那条 import 会报 TS7016。
 *
 * 这里**不能**简单改指 `src/ownership-store.ts`：`src/` 与 `lib/` 是两份独立模块，
 * 测试夹具一旦从 `src/` 导入，`resetCacheForTests()` 清掉的就是源码那份的缓存，
 * 而被测代码用的是 `lib/` 那份 —— 两份进程内缓存各自残留，用例之间互相串味。
 * 测试要测的是**产物**，所以 import 必须留在 `lib/`，类型从这里补。
 *
 * 重定向到 `lib/types/` 的真实声明，而不是 `src/`：产物才是被测对象，两者形状若有漂移，
 * 类型检查应当跟着产物走。
 */
export * from '../../lib/types/ownership-store.js';
