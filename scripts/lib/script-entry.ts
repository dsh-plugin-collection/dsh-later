/**
 * CLI 入口识别 —— 「我这个文件是不是被当成脚本直接跑的」。
 *
 * ## 为什么需要独立成模块
 *
 * 迁移期每个脚本旁边留了一行 `.mjs` shim（`export * from './x.ts'`），好让
 * `package.json` 与文档里既有的 `node scripts/x.mjs` 继续工作。代价是**入口身份不再唯一**：
 * `process.argv[1]` 指向 shim，而被求值的是 `.ts` 本体。
 *
 * 原先每个脚本自己写 `import.meta.url === pathToFileURL(resolve(argv[1])).href`，
 * 那个判断在 shim 形态下**恒假**，于是：
 *
 * ```
 * $ node scripts/lib-reachability.mjs     # 本意是跑可达性检查
 * $ echo $?                               # 0
 * ```
 * —— 什么都没做、一个字都没打、退出码 0。这是本仓库最厌恶的那种失败（绿色空跑），
 * 而它在这批迁移里**踩了不止一次**（`check:lib-reach`、`check:release`、`npm test`
 * 三处各自静默过一轮）。
 *
 * ## 为什么这个函数要从"各自的脚本"里提出来
 *
 * 八个脚本各抄一份，抄的时候只要有一处漏掉 shim 分支，就又出现一次静默退出，而且
 * 从外面看不出来——**同一段判断存在多份，本身就是这个坑的复发机制**。
 *
 * ## 为什么加 `warnOnSilentExit`
 *
 * 上面那个失败形状的判据极其稳定：**退出码 0 + 零输出**。它不是"跑通了但没话说"
 * （真跑通必然至少打一行结论），所以可以机械地识别。自检只在被当作入口时挂上，
 * 进程正常结束时若「stdout 一个字都没有 + 没显式声明沉默」，就往 stderr 打一句警告。
 *
 * 不把它做成"非零退出"：仓库里确实有合法的安静入口（`--help` 之外的空跑分支），
 * 把警告升级成红会让这条自检自己变成噪音，最后被注释掉。**警告够了**：下一次有人
 * 盯着 CI 或本地终端时，"aw 一行 awk 警告"比"一片绿"显眼得多。
 *
 * @module scripts/lib/script-entry
 */

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * 判断本模块是否应该执行 CLI 分支。
 *
 * 同时认两种身份：
 *  1. 本体被 `node x.ts` 直接执行（`import.meta.url` 与 `argv[1]` 相同）；
 *  2. 本体是 `.mjs` shim 的**目标**（`argv[1]` 是 `x.mjs`，本模块是 `x.ts`）。
 *
 * 第 2 条不是"顺手兼容"：迁移期 `npm test` / `npm run check:release` 等入口**就是**
 * shim，少了它整条门禁静默失效。
 *
 * @param moduleUrl 本模块的 `import.meta.url`。
 * @param argv1 `process.argv[1]`（可能为 undefined，例如被 `node -e` 引入时）。
 * @returns 是否作为脚本入口运行。
 */
export function isScriptEntry(moduleUrl: string, argv1: string | undefined): boolean {
  if (argv1 === undefined) return false;
  const self = pathToFileURL(resolve(argv1)).href;
  if (moduleUrl === self) return true;
  // shim 形态：本模块是 `.ts`，而入口是**同目录同基名**的 `.mjs`。
  // 方向固定（.ts → .mjs），不从入口反推，避免把 `x.mjs` 当成 `x.ts` 的"本体"。
  const sourceUrl = new URL(moduleUrl).href;
  // 左边保留 `.ts`、右边把入口的 `.mjs` 换成 `.ts`，两边都带扩展名才可比。
  return sourceUrl.endsWith('.ts') && sourceUrl === `${self.slice(0, -'.mjs'.length)}.ts`;
}

/**
 * 给「被当作入口跑」的脚本挂一条**静默退出**自检。
 *
 * 判据：进程以 0 退出、stdout 零字节、且调用方没声明"这次本来就该安静"。
 * 命中就往 stderr 打一行警告并带上脚本名，指向本模块的文档。
 *
 * 只警告、不改退出码，理由见文件头最后一段。
 *
 * @param options.name 脚本名（仅用于提示文案）。
 * @param options.allowSilence 允许安静退出（例如 `--help` 之外确实无话可说的分支）。
 * @returns void（只挂监听，不返回值）。
 */
export function warnOnSilentExit(options: { name?: string; allowSilence?: boolean } = {}): void {
  if (options.allowSilence === true) return;
  const name = options.name ?? process.argv[1] ?? 'script';
  process.on('exit', (code) => {
    if (code !== 0) return;
    // `process.stdout.write` 的字节数才是判据：`console.log('')` 也算写过（但不该算"有输出"）。
    // 这里用「本轮有没有写过非空白内容」，比累计字节数更贴近"有没有人看得到结论"。
    if (hasVisibleStdout) return;
    process.stderr.write(
      `\n[script-entry] ⚠ ${name} 以 0 退出但 stdout 一个字都没有。\n` +
      '  这多半是 CLI 入口身份判假（`isScriptEntry` 没认出 shim 形态）：脚本根本没开工，\n' +
      '  而退出码与日志都像成功。判据来自 scripts/lib/script-entry.ts 的文件头。\n',
    );
  });
  // 通过包装 stdout.write 记录"有没有写过非空白内容"。不去 patch console：很多脚本
  // 直接用 process.stdout.write（转发子进程输出），两条都要覆盖。
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: unknown, ...rest: unknown[]): boolean => {
    if (typeof chunk === 'string' && chunk.trim() !== '') hasVisibleStdout = true;
    else if (chunk instanceof Uint8Array && chunk.length > 0) hasVisibleStdout = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (original as any)(chunk, ...rest);
  }) as typeof process.stdout.write;
}

/** 本进程有没有向 stdout 写过**可见内容**（这个自检的唯一判据）。 */
let hasVisibleStdout = false;
