/**
 * 「回算一条老条目的到期时刻」必须是**单会话读**（架构评审 A-3）。
 *
 * ## 缺陷本体
 *
 * `src/index.ts` 的 `resolveScheduledAt` 接线（0.2.0 之前就有）为了拿**一条**条目的
 * `createdAt`，写成了 `listOwnershipSnapshots().find(...)` —— 那是 `readdirSync` 整个
 * sidecar 目录再逐个文件 `statSync`。而 `getOwnership(sessionId, id)` 一直是单键读
 * （`src/ownership-store.ts`，早于本任务就存在）。同一个判据在本仓有两份实现，较慢的
 * 那份漏了 issue #199 的教训：`hasOverdueEntry` 已经为此改成单会话读（那处注释算过账），
 * 本处没有跟着改。
 *
 * ## 实测代价（本机，2024MB 内存 / 261 个 sidecar 文件）
 *
 *  - `listOwnershipSnapshots()`：**2.02ms/次**（readdir + 261 次 stat，随历史文件数线性增长）
 *  - `getOwnership(id, id)`：**0.003ms/次**（一次 stat + 命中进程内缓存）
 *  - 比值 ≈ **670 倍**（issue #199 当年记的是 172 倍，那时目录里的文件更少——同一条曲线）
 *
 * 而这个函数挂在宿主级扫描器上：每轮 `runSweep` 会为**每一条**缺 `scheduledAt` 的老条目
 * 调一次（`earliestOf` 遍历该会话的全部条目），外加 `reschedule()` 再遍历一遍。一台用了
 * 一两个月的机器（261 个会话）上，一轮扫描就要为此白付十几毫秒的**同步** IO。
 *
 * ## 判据为什么按**调用栈归属**分类，而不是总量
 *
 * 扫描器**本来就该**枚举一次目录（`snapshots()` 是它的数据源，那是正当的全目录读）。
 * 所以「readdirSync 总次数」无法区分"扫描器枚举"与"回算共用了一次枚举"。这里按每次
 * `node:fs` 调用的**调用栈**归属：栈里出现 `resolveScheduledAt` 的那一次，就是回算路径
 * 自己的账。修复前那个数是 ≥1（它还额外把整个目录 stat 了一遍），修复后是 0。
 *
 * 判据还必须**非空**：如果 `resolveScheduledAt` 压根没被调用（例如会话没发布、函数
 * 在第二行就早退），"0 次 readdir"是白给的。所以再加一条：栈属于 `resolveScheduledAt` 的
 * `statSync` 恰好 ≥1 —— 证明它真的走到了读盘那一行、且读的是单个文件。
 *
 * @module tests/resolve-scheduled-at-single-read
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as plugin from '../lib/index.js';
import { freshOwnershipDir } from './helpers/ownership-state.ts';
import { FakeAgent } from './helpers/fake-agent.ts';
import { FakeSession } from './helpers/fake-session.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

/**
 * 播一条 **v2 老条目**：sidecar 里没有 `scheduledAt`（无到期索引），会话日志里有一条
 * 对应的 `schedule/change create`（`after` 形态，时刻 = `createdAt + afterSeconds`）。
 *
 * 这正是 `resolveScheduledAt` 存在的理由（v2→v3 迁移的读侧半面）：索引面读不出时刻时
 * 只能回算，回算要 `createdAt`，而 `createdAt` 只在 sidecar 里。
 *
 * `createdAt` 刻意放到**未来**：这样回算出来的目标时刻也在未来，`settle()` 判「没到期」
 * 直接 skip——用例只想量回算这一次读盘，不想把冷唤醒/投递卷进来（那是 11b 的事）。
 */
function seedLegacyEntry(sessionId: string, prompt: string) {
  const session = new FakeSession(sessionId);
  const createdAt = Date.now() + 10 * 60_000;
  session.append('schedule/change', {
    version: 1,
    operation: 'create',
    schedule: { id: 'schedule-legacy', kind: 'after', prompt, afterSeconds: 60, scheduledAt: new Date(createdAt + 60_000).toISOString() },
  });
  writeFileSync(
    join(process.env.DSH_LATER_STATE_DIR!, `${sessionId}.json`),
    `${JSON.stringify({ version: 2, entries: { 'schedule-legacy': { delivery: 'context', createdAt, uid: 'uid-legacy' } } }, null, 2)}\n`,
    'utf8',
  );
  return session;
}

/**
 * 起一次真装配，并让会话处于**已发布**状态（`ctx.sessions.get` 认它）。
 *
 * 为什么必须发布：`resolveScheduledAt` 第一件事就是 `ctx.sessions.get(sessionId)`，
 * 拿不到就 `return undefined`——那样它会一行 IO 都不做，「0 次全目录扫」就是白给的结论。
 */
async function bootAssembly(session: FakeSession) {
  const defs = new Map<string, any>();
  const toolsSvc = {
    register(tool: any) {
      defs.set(`tool:${tool.name}`, tool);
      return () => defs.delete(`tool:${tool.name}`);
    },
  };
  const agent = new FakeAgent({ id: session.header.id, session, hostCtx: true, toolSink: defs });
  const ctx = new Context();
  ctx.provide('agents', { roots: () => [agent], get: () => agent, isOwnedBy: () => false, list: () => [agent] });
  ctx.provide('sessions', { flush: async () => true, get: () => session });
  ctx.provide('tools', toolsSvc);
  ctx.provide('commands', { register: () => () => undefined });
  // 只有 describe 的假 settings：本文件与 settings 成本无关（那条由 settings-describe-cost 管），
  // 给空值即可，也不该因为缺 `update` 而改变 0.2.0 轨道的分支。
  ctx.provide('settings', { describe: () => [{ ns: 'later', value: {} }] });
  ctx.provide('skills', { registerProvider: () => () => undefined });

  const fiber = await ctx.plugin(
    { apply: plugin.apply, inject: plugin.inject, name: plugin.name, Config: plugin.Config },
    {},
  );
  await flush();
  return { ctx, defs, agent, session, fiber };
}

test('resolveScheduledAt 只读本会话的 sidecar：一次扫描里它不枚举目录（A-3）', async () => {
  freshOwnershipDir();
  const nonce = `RESOLVE-${Math.random().toString(36).slice(2, 8)}`;
  const session = seedLegacyEntry('session-resolve', nonce);
  // 目录里再塞几个别的会话，让「全目录扫」与「单会话读」在调用次数上必然拉开距离。
  for (let index = 0; index < 20; index += 1) {
    writeFileSync(
      join(process.env.DSH_LATER_STATE_DIR!, `session-noise-${index}.json`),
      `${JSON.stringify({ version: 3, entries: {}, paused: {} })}\n`,
      'utf8',
    );
  }

  const { syncBuiltinESMExports } = await import('node:module');
  const fs = (await import('node:fs')).default;
  const originalStat = fs.statSync;
  const originalReaddir = fs.readdirSync;
  /** 栈里出现 `resolveScheduledAt` 才算回算路径自己的账（理由见模块头）。 */
  const attributed = (stack: string): boolean => stack.includes('resolveScheduledAt');
  const counts = { readdir: 0, readdirFromResolve: 0, statFromResolve: 0 };
  (fs as any).statSync = (...args: any[]) => {
    const stack = new Error().stack ?? '';
    if (attributed(stack)) counts.statFromResolve += 1;
    return (originalStat as any)(...args);
  };
  (fs as any).readdirSync = (...args: any[]) => {
    const stack = new Error().stack ?? '';
    counts.readdir += 1;
    if (attributed(stack)) counts.readdirFromResolve += 1;
    return (originalReaddir as any)(...args);
  };
  syncBuiltinESMExports();

  let boot: Awaited<ReturnType<typeof bootAssembly>> | undefined;
  try {
    boot = await bootAssembly(session);
    // 起步扫描与 reschedule 都是异步的（`void sweep()`），让它们落定。
    await flush();

    // 非空判据：回算真的走到了读盘那一行（否则下面的 0 次是白给的）。
    assert.ok(
      counts.statFromResolve >= 1,
      `回算必须真的执行（否则"0 次全目录扫"是空结论）：statFromResolve=${counts.statFromResolve}`,
    );
    // 扫描器本身要枚举目录（这是它的数据源，正当的全目录读）；证明本轮真的扫过。
    assert.ok(counts.readdir >= 1, '扫描器本轮应至少枚举一次目录（否则没东西可测）');
    assert.equal(
      counts.readdirFromResolve,
      0,
      `回算一条条目不得枚举整个 sidecar 目录（实测 ${counts.readdirFromResolve} 次）：应走 getOwnership 单键读`,
    );
    // 单键读只碰一个文件（缓存命中时是 1 次 stat，未命中是 1 次 stat + 1 次 readFileSync）。
    assert.ok(
      counts.statFromResolve <= 4,
      `回算的 stat 次数应与"一条条目"相称（实测 ${counts.statFromResolve} 次；修复前是 1 + 目录文件数）`,
    );
  } finally {
    (fs as any).statSync = originalStat;
    (fs as any).readdirSync = originalReaddir;
    syncBuiltinESMExports();
    if (boot !== undefined) await boot.fiber.dispose();
  }
});
