/**
 * host 入口的激活门控回归测试（/later 消失事故）。
 *
 * 事故形态：`src/index.ts` 的模块级 `inject` 里列了 `'locale'`。cordis 把顶层
 * inject 当**激活门控**——服务不来，整个入口就永久 `pending`，于是
 * `ctx.commands.register` 一次都没执行，`/later`、`/schedule`、`/user-schedule-*`
 * 集体消失。宿主日志的表现是：
 *
 *   dsh: warning: 1 entry did not activate
 *   later (dsh-later): pending (waiting for service: locale)
 *
 * `locale` 是 client 侧服务（`@deepseek-ai/dsh-client-locale`），host 平面永远没有，
 * 所以它绝不能出现在这份清单里。引入方是 commit b7fc4b7（host 侧文案 i18n）。
 *
 * 本文件锁三件事：
 *  1. host 顶层 inject 不含任何 client 平面服务；
 *  2. locale 的三处消费点保持可选链——去掉门控后拿不到语言必须**静默走默认值**，
 *     而不是抛错（否则等于把事故换成另一个事故）；
 *  3. client 入口**可以**列 `locale`（那里它真实存在），两代平面是有意不对称的，
 *     防止有人"统一两边"把它加回 host。
 *
 * ## 判据从哪来（哪些是契约、哪些是写法）
 *
 * 第 1 条**必须**是结构性的：顶层 `inject` 是 cordis 的激活门控，它是一张**声明**，
 * 被断言的东西本来就是「这份声明出现了哪些名字」——没有行为可测（服务齐备时它永远
 * 是绿的，这正是事故能发生的原因）。但"读"这件事从**正则抠源码**换成**读运行期导出的
 * 数组**：`lib/index.js` 的 `inject` 就是宿主加载时拿到的那个值。抠源码还会因为
 * `inject` 换了写法（比如从 `export const inject = [...]` 做成 `inject = names`）而假红。
 *
 * 第 2 条原来也是读源码：`ctx.get('locale')` 后面必须紧跟 `?.`。那是钉**语法**，
 * 而这条契约真正的意思是「locale 缺席时入口仍能激活」——那件事只有起一次真装配才量得到。
 * 所以改成：在**完全不提供 locale 服务**的宿主面上 `apply` 一次，断言 slash 命令真的
 * 注册上了。它同时覆盖第 1 条的后半句：如果谁把 `locale` 加回顶层 `inject`，cordis 会
 * 让这个 fiber 停在 `pending`，命令一条都注册不进来。
 *
 * 第 3 条同样从"读源码里的字符串数组"换成"读 client 编译产物的导出"。
 *
 * @module tests/host-entry-activation
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Context } from '@deepseek-ai/cordis';
import ts from 'typescript';
import * as hostPlugin from '../lib/index.js';
import { compileClientModule, makeHostRequire } from './helpers/settings-render-harness.ts';

const repoRoot = new URL('..', import.meta.url).pathname;
const skip = existsSync(join(repoRoot, 'node_modules/esbuild')) ? false : 'node_modules/esbuild 不在';

/** client 平面独有、host 平面上永远不出现的服务名。 */
const CLIENT_ONLY_SERVICES = ['locale', 'slots', 'conversation', 'uiConversation', 'configForms', 'settingsScope'];

/**
 * 从**源码**里读模块级 `inject` 的字符串成员。
 *
 * ⚠️ 为什么不读 `lib/index.js` 的同名导出：`lib/` 是构建产物，本仓惯例是「集成时由
 * Lead 统一重建」，所以它可能滞后于 `src/`。拿滞后产物做护栏，会在**最该报警的时候**
 * （有人刚把 `locale` 加进 `src/index.ts` 但还没重建）静默通过——这条守卫的全部价值
 * 就没了。`tests/error-code-superset` 与 `tests/runtime-hydration` 都出于同一理由读源码。
 *
 * 也不再用正则抠 `export const inject = [...]`：那会把「换个写法就红」写进守卫里
 * （比如先声明 `const HOST_SERVICES = [...]` 再 `export const inject = HOST_SERVICES`）。
 * 这里走 TypeScript 的解析器拿**数组字面量的字符串成员**，写法自由、语义不变。
 */
function hostInjectFromSource(): string[] | undefined {
  const file = join(repoRoot, 'src/index.ts');
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  /** 只认 `[]` 里全是字符串字面量的那种数组；其它形状返回 undefined（不是空数组）。 */
  const literalsOf = (node: ts.Node | undefined): string[] | undefined => {
    if (node === undefined || !ts.isArrayLiteralExpression(node)) return undefined;
    const out: string[] = [];
    for (const element of node.elements) {
      if (!ts.isStringLiteral(element)) return undefined;
      out.push(element.text);
    }
    return out;
  };
  let found: string[] | undefined;
  source.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return;
    for (const declaration of node.declarationList.declarations) {
      if (declaration.name.getText(source) !== 'inject') continue;
      found = literalsOf(declaration.initializer);
    }
  });
  return found;
}

/** 宿主入口的顶层 inject（源码口径；`lib/` 滞后不影响本判据）。 */
const HOST_INJECT: readonly string[] = hostInjectFromSource() ?? [];

test('host 入口的顶层 inject 不得列 client 平面服务（/later 消失的根因）', () => {
  // 先确认解析器没空转：解析不到 inject 时下面的 `offenders` 会恒为空（永真）。
  assert.ok(HOST_INJECT.length > 0, 'src/index.ts 里应有模块级 inject = [...]（全是字符串字面量）');
  const offenders = HOST_INJECT.filter((name) => CLIENT_ONLY_SERVICES.includes(name));
  assert.deepEqual(offenders, [], `host 顶层 inject 含 client 服务 ${offenders.join(', ')} → 入口永久 pending`);
  // 顺带确认该列的还在，避免"为修 bug 把依赖删光"让插件静默退化。
  for (const required of ['agents', 'sessions', 'tools', 'commands', 'settings']) {
    assert.ok(HOST_INJECT.includes(required), `host 顶层 inject 应保留 '${required}'`);
  }
});

/**
 * 起一次**没有 locale 服务**的宿主装配，返回 slash 命令的注册台账。
 *
 * 这是事故的最小复现环境：`locale` 永远拿不到，正是 host 平面的常态。如果
 * `src/index.ts` 里那个 locale 消费点去掉了可选链、抛在里面，或者 `locale` 被加回了
 * 顶层 `inject`，命令就不会（或不会全部）注册进来。
 */
async function bootWithoutLocale(): Promise<{ commands: string[]; dispose: () => Promise<void> }> {
  const commands: string[] = [];
  const ctx = new Context();
  ctx.provide('agents', { roots: () => [], get: () => undefined, isOwnedBy: () => false, list: () => [] });
  ctx.provide('sessions', { flush: async () => true, get: () => undefined });
  ctx.provide('tools', { register: () => () => undefined });
  ctx.provide('commands', {
    register: (definition: { name: string }) => {
      commands.push(definition.name);
      return () => undefined;
    },
  });
  // 0.2.0 轨道：只有 describe 的 settings，`register` 不存在——本仓的双轨探测要靠它。
  ctx.provide('settings', { describe: () => [{ ns: 'later', value: {} }] });
  ctx.provide('skills', { registerProvider: () => () => undefined });
  // ⚠️ 刻意**不** provide('locale')：那正是 host 平面的真实状态。

  // 装配用**源码口径**的 inject（判据要的是 src 的真实声明）；`apply` 只能用 lib/
  // 的产物（node 不能直接 import .ts）。所以这里先对账：lib/ 的 inject 与 src 不一致时
  // 说明产物滞后，此时本文件改去看「源码声明是否含 client 服务」（上一条），
  // 装配那一条只用 lib/ 的真实名单，并用 exported inject 与源码口径的差集提示重建。
  const exportedInject: string[] = ((hostPlugin as any).inject ?? []) as string[];
  const onlyInSource = HOST_INJECT.filter((name) => !exportedInject.includes(name));
  assert.deepEqual(
    onlyInSource,
    [],
    `lib/index.js 的 inject 缺了 src/index.ts 里的 ${onlyInSource.join(', ')}：产物滞后，先 npm run build`,
  );
  const fiber = await ctx.plugin(
    { apply: (hostPlugin as any).apply, inject: exportedInject, name: (hostPlugin as any).name, Config: (hostPlugin as any).Config },
    {},
  );
  // `apply` 里的注册有微任务在飞（`ctx.inject` 的回调延后一个微任务），让它落定。
  await new Promise((resolve) => setTimeout(resolve, 60));
  return { commands, dispose: () => fiber.dispose() };
}

test('locale 缺席时入口仍激活：slash 命令照常全部注册（可选链的真实判据）', async () => {
  const boot = await bootWithoutLocale();
  try {
    // 事故现场是「0 条」：入口停在 pending，`ctx.commands.register` 一次都没执行。
    for (const name of [
      'user-schedule-create',
      'user-schedule-list',
      'user-schedule-delete',
      'user-schedule-edit',
      'user-schedule-pause',
      'user-schedule-resume',
      'user-schedule-steer-now',
    ]) {
      assert.ok(boot.commands.includes(name), `locale 缺席时 ${name} 必须仍被注册（实际注册了 ${boot.commands.length} 条：${boot.commands.join(', ')}）`);
    }
    // 两个别名命令也在（它们与上面那组同一个注册点）。
    assert.ok(boot.commands.length >= 9, `应至少注册 9 条命令，实际 ${boot.commands.length} 条`);
  } finally {
    await boot.dispose();
  }
});

test('两代平面有意不对称：client 入口可以列 locale', { skip }, async () => {
  // client 平面的 `locale` 服务真实存在，列它是正确的；两代平面不允许"统一"。
  // 判据读**编译产物**里的导出（宿主加载 client 包时拿的就是它），不读源码字节。
  const mod = await compileClientModule('client/index.tsx', makeHostRequire());
  const clientInject = (mod as any).inject as string[] | undefined;
  assert.ok(Array.isArray(clientInject), 'client 入口必须导出模块级 inject 数组');
  assert.ok(clientInject.includes('locale'), 'client 平面的 locale 服务真实存在，列它是正确的');
});
