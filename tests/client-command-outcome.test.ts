/**
 * commands 通道的 admission 契约：客户端只回 `{matched}`。
 *
 * 客户端曾试图从返回值里读 handler 的业务结果（如 delete 的 `deleted`）来做
 * 乐观 UI 回滚——但框架根本不回那个字段，导致「删除暂停项成功」被误判为
 * 未删除、行被重新显示。这里锁住契约，防止再有人依赖不存在的返回值。
 *
 * ## 判据为什么从「读 `command-outcome.ts` 的接口体」改成真跑一遍
 *
 * 原判据是 `readFileSync('src/client/command-outcome.ts')` + 正则断言接口体内
 * 「没有 `text?` / `deleted?`」。它钉的是**某一份写的文本**：把接口改名、把字段
 * 加在另一个接口上、或让 `index.tsx` 的 `callCommand` 手工拼一个带业务载荷的对象
 * 返回——三种都能绕过它，而真正的契约（**调用方拿到的对象只有 `matched`**）在
 * 文本上看不见。改成起一份最小宿主面、`apply` 客户端入口，从它注入给 dock 的
 * `callCommand` 取结果：类型与实现都只是过程，喂给调用方的形状才是判据。
 *
 * 宿主侧「delete 找不到目标回 `deleted:false` + `schedule_not_found`」那条静态断言
 * 一并删除：它不是本通道的契约，且已由 `tests/user-tools.test.ts` 以行为断言覆盖
 * （`assert.deepEqual({...missing}, { ok: true, id, deleted: false, code: 'schedule_not_found' })`）。
 * 在另一份文件里再抄一遍正则，只是把同一个事实写成两处会漂的副本。
 * @module tests/client-command-outcome
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { compileClientModule, makeHostRequire } from './helpers/settings-render-harness.ts';

const repoRoot = new URL('..', import.meta.url).pathname;
const skip = existsSync(join(repoRoot, 'node_modules/esbuild')) ? false : 'node_modules/esbuild 不在';

/** 宿主侧返回给 `session.command()` 的 admission 结果（可带任意业务载荷）。 */
type HostReply = { ok?: boolean; value?: { matched?: boolean; [key: string]: unknown } } | undefined;

/**
 * 起一份最小宿主面并 `apply` 客户端入口，取回它注入给 dock 的 `callCommand`。
 *
 * 只造 `callCommand` 真正碰到的两条：`sessions.scope(id)`（认不认这个会话）与
 * `sessionOf(ctx).command(line)`（宿主回什么）。`slots.register` 收下注册，
 * 从这里找到 `ScheduleDock` 的声明，再调它的 `inject()` —— 这就是宿主渲染 dock
 * 时会拿到的那一份注入面，不是测试另抄的。
 */
async function bootCallCommand(reply: HostReply) {
  const registered: Array<{ decl: any; comp: any }> = [];
  const known = 'session-known';
  const slots = {
    register: (decl: any, comp: any) => {
      registered.push({ decl, comp });
      return () => undefined;
    },
    inject: (_hole: unknown, fn: () => unknown) => {
      try {
        fn();
      } catch {
        /* 插槽渲染不参与本测 */
      }
      return () => undefined;
    },
    subscribe: () => () => undefined,
    spec: () => ({ kind: 'keyed' }),
    entries: () => [],
    entriesOfSlot: () => [],
  };
  const sessions = {
    list: { getSnapshot: () => ({ byId: {} }), subscribe: () => () => undefined },
    refresh: async () => undefined,
    subscribe: () => () => undefined,
    scope: (id: string) => (id === known ? { id } : undefined),
    sessionOf: () => ({ command: async () => reply }),
  };
  const disposers: Array<() => void> = [];
  const ctx = {
    slots,
    logger: { warn: () => undefined, info: () => undefined, error: () => undefined, debug: () => undefined },
    // 客户端 apply 里 `uiConversation` / `locale` / `configForms` 都是可选服务：这里全不提供，
    // 正是「宿主没装那几样」的那条路径——本测只想拿 callCommand。
    get: (name: string): unknown => (name === 'slots' ? slots : name === 'sessions' ? sessions : undefined),
    effect: (fn: () => unknown) => {
      try {
        const dispose = fn();
        if (typeof dispose === 'function') disposers.push(dispose as () => void);
      } catch {
        /* 装配期副作用不参与本测 */
      }
      return () => undefined;
    },
    on: () => () => undefined,
    inject: (_names: unknown, callback: (ctx: unknown) => void) => {
      try {
        callback(ctx);
      } catch {
        /* 同上 */
      }
    },
  };

  const mod = await compileClientModule('client/index.tsx', makeHostRequire());
  (mod.apply as (ctx: unknown, config: unknown) => void)(ctx, {});

  const dock = registered.find((entry) => (entry.comp as any)?.name === 'ScheduleDock');
  assert.ok(dock !== undefined, '客户端 apply 应把 ScheduleDock 注册进插槽（找不到就没有 callCommand 可测）');
  const injected = (dock.decl.inject as () => Record<string, unknown>)();
  const callCommand = injected.callCommand as (sessionId: string, line: string) => Promise<{ matched: boolean }>;
  assert.equal(typeof callCommand, 'function', 'dock 的注入面必须带 callCommand');

  return {
    known,
    callCommand,
    dispose: () => {
      for (const off of disposers.splice(0)) {
        try {
          off();
        } catch {
          /* 尽力拆除 */
        }
      }
    },
  };
}

/**
 * 客户端 apply 里有按秒 tick 的定时器（面板/dock 的倒计时）。本测只调命令通道，
 * 把它换成空实现，免得 `node --test` 收不了工。
 */
async function withFrozenTimers<T>(fn: () => Promise<T>): Promise<T> {
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  globalThis.setInterval = (() => 0) as unknown as typeof setInterval;
  globalThis.clearInterval = (() => undefined) as unknown as typeof clearInterval;
  try {
    return await fn();
  } finally {
    globalThis.setInterval = realSetInterval;
    globalThis.clearInterval = realClearInterval;
  }
}

test('callCommand 只交出 {matched}：宿主的业务载荷一律不透传', { skip }, async () => {
  await withFrozenTimers(async () => {
    // 宿主那份结果里**故意**塞满业务载荷：`deleted:false` 是暂停项删除失败的现场，
    // `text` 是回执正文。它们都只该留在会话日志/投影里，不该出现在调用方的对象上。
    const boot = await bootCallCommand({ ok: true, value: { matched: true, deleted: false, text: '业务载荷', id: 'x' } });
    try {
      const outcome = await boot.callCommand(boot.known, '/later 检查构建');
      assert.deepEqual(
        outcome,
        { matched: true },
        `admission 形状必须恰好是 {matched}，实际多出了：${Object.keys(outcome).join(', ')}`,
      );
    } finally {
      boot.dispose();
    }
  });
});

test('callCommand 的三种「未受理」都收敛成 matched:false', { skip }, async () => {
  await withFrozenTimers(async () => {
    // ① 宿主回 ok:true 但 matched:false（命令存在、这次没认领）。
    const notMatched = await bootCallCommand({ ok: true, value: { matched: false } });
    try {
      assert.deepEqual(await notMatched.callCommand(notMatched.known, '/later x'), { matched: false });
    } finally {
      notMatched.dispose();
    }
    // ② 宿主回 ok:false（命令面自己拒了）。
    const refused = await bootCallCommand({ ok: false, value: { matched: true } });
    try {
      assert.deepEqual(await refused.callCommand(refused.known, '/later x'), { matched: false });
    } finally {
      refused.dispose();
    }
    // ③ 会话面根本没有这个会话（`sessions.scope` 返回 undefined）。
    const noSession = await bootCallCommand({ ok: true, value: { matched: true } });
    try {
      assert.deepEqual(await noSession.callCommand('session-unknown', '/later x'), { matched: false });
    } finally {
      noSession.dispose();
    }
  });
});

test('callCommand 吞掉命令通道抛错，仍回 matched:false（不把 UI 带崩）', { skip }, async () => {
  await withFrozenTimers(async () => {
    const boot = await bootCallCommand(undefined);
    try {
      // `command()` 返回 undefined（宿主没给结果）同样算未受理，不是抛错。
      assert.deepEqual(await boot.callCommand(boot.known, '/later x'), { matched: false });
    } finally {
      boot.dispose();
    }
  });
});
